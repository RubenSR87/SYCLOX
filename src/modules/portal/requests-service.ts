import { randomUUID } from 'node:crypto';
import type { Actor } from '@/server/auth/actor';
import {
  assertEmpresaScope,
  canAccessEmpresa,
  requireActorWithAmbito,
  requirePermission,
} from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type { ContactoSolicitud, SolicitudRecord, SycloxDatabase } from '@/server/db/types';
import {
  cleanupFiles,
  MAX_REQUEST_FILES,
  MAX_REQUEST_TOTAL_BYTES,
  persistConfirmedFileRecord,
  toArchivoPublico,
  validateUploadedFiles,
  writeUploadedBuffersToDisk,
  type ArchivoPublico,
} from '@/server/files/file-service';
import { hashPayload, runIdempotentTransaction } from '@/server/http/idempotency';
import { DomainError, type FieldError } from '@/server/http/problem';
import { paginateSlice, type PaginationMeta, type PaginationParams } from '@/server/http/response';

export type EstadoSolicitud = 'recibida' | 'en_atencion' | 'oferta_publicada';

export interface SolicitudResumen {
  id: string;
  codigo: string;
  referencia?: string | null;
  descripcion: string;
  cantidad: number;
  estado: EstadoSolicitud;
  creadaEn: string;
  empresaId?: string;
  empresaNombre?: string;
}

export interface SolicitudPublicaDetalle {
  id: string;
  codigo: string;
  descripcion: string;
  cantidad: number;
  estado: EstadoSolicitud;
  creadaEn: string;
  contacto: ContactoSolicitud | null;
  referencia: string | null;
  adjuntos: ArchivoPublico[];
}

export interface SolicitudComercialDetalle extends SolicitudPublicaDetalle {
  empresaId: string;
  empresaNombre: string;
}

function deriveSolicitudEstado(db: SycloxDatabase, solicitudId: string): EstadoSolicitud {
  const quotes = db.cotizaciones.filter(
    (c) => c.origen.tipo === 'solicitud' && c.origen.solicitudId === solicitudId,
  );
  if (quotes.some((c) => Boolean(c.versionPublicadaId))) {
    return 'oferta_publicada';
  }
  if (quotes.length > 0) {
    return 'en_atencion';
  }
  return 'recibida';
}

function findSolicitudByIdOrCodigo(db: SycloxDatabase, key: string): SolicitudRecord | null {
  return (
    db.solicitudes.find((s) => s.id === key) ??
    db.solicitudes.find((s) => s.codigo.toUpperCase() === key.trim().toUpperCase()) ??
    null
  );
}

function resolveSolicitudAttachments(db: SycloxDatabase, solicitud: SolicitudRecord): ArchivoPublico[] {
  return solicitud.archivoIds
    .map((id) => {
      const archivo = db.archivos.find((a) => a.id === id);
      const confirmed = db.vinculosArchivos.some(
        (v) =>
          v.archivoId === id &&
          v.tipoRecurso === 'solicitud_adjunto' &&
          v.recursoId === solicitud.id &&
          v.confirmado,
      );
      return archivo && confirmed ? toArchivoPublico(archivo) : null;
    })
    .filter((item): item is ArchivoPublico => item !== null);
}

function parseCreateSolicitudData(raw: unknown): {
  descripcion: string;
  cantidad: number;
  contacto: ContactoSolicitud | null;
  referencia: string | null;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'La parte datos de la solicitud debe ser un objeto JSON válido.',
    });
  }

  const input = raw as Record<string, unknown>;
  const errors: FieldError[] = [];

  const descripcion = typeof input.descripcion === 'string' ? input.descripcion.trim() : '';
  if (!descripcion) {
    errors.push({ campo: 'descripcion', mensaje: 'La descripción es obligatoria.' });
  }

  const cantidad = typeof input.cantidad === 'number' ? input.cantidad : Number(input.cantidad);
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    errors.push({ campo: 'cantidad', mensaje: 'Debe ser una cantidad entera positiva.' });
  }

  let contacto: ContactoSolicitud | null = null;
  if (input.contacto !== undefined && input.contacto !== null) {
    if (typeof input.contacto !== 'object' || Array.isArray(input.contacto)) {
      errors.push({ campo: 'contacto', mensaje: 'Formato de contacto inválido.' });
    } else {
      const c = input.contacto as Record<string, unknown>;
      const nombre = typeof c.nombre === 'string' ? c.nombre.trim() || undefined : undefined;
      const email = typeof c.email === 'string' ? c.email.trim() || undefined : undefined;
      const telefono = typeof c.telefono === 'string' ? c.telefono.trim() || undefined : undefined;
      if (nombre || email || telefono) {
        contacto = { nombre, email, telefono };
      }
    }
  }

  const referencia =
    typeof input.referencia === 'string' ? input.referencia.trim() || null : null;

  if (!contacto && !referencia) {
    errors.push({
      campo: 'contacto',
      mensaje: 'Indica al menos un dato de contacto o una referencia.',
    });
  }

  if (errors.length > 0) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Los datos de la solicitud son inválidos.',
      errors,
    });
  }

  return { descripcion, cantidad, contacto, referencia };
}

export async function crearSolicitudPortal(
  actor: Actor,
  rawDatos: unknown,
  files: File[],
  idempotencyKey: string,
): Promise<{ status: number; location: string; data: SolicitudPublicaDetalle }> {
  if (actor.ambito !== 'cliente' || !actor.empresaId) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'Solo una cuenta cliente activa puede crear solicitudes en el portal.',
    });
  }
  requirePermission(actor, 'portal.solicitudes.crear');
  return createRequest(actor, actor.empresaId, rawDatos, files, idempotencyKey, '/api/v1/portal/solicitudes');
}

export async function createCommercialRequest(actor: Actor, input: Record<string, unknown>, key: string) {
  requirePermission(actor, 'comercial.solicitudes.crear');
  const empresaId = typeof input.empresaId === 'string' ? input.empresaId.trim() : '';
  if (!empresaId) throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail: 'Selecciona una empresa.' });
  assertEmpresaScope(actor, empresaId);
  return createRequest(actor, empresaId, input, [], key, '/api/v1/comercial/solicitudes');
}

async function createRequest(actor: Actor, empresaId: string, rawDatos: unknown, files: File[], idempotencyKey: string, resourceKey: string) {
  const parsedData = parseCreateSolicitudData(rawDatos);
  const validatedUploads = await validateUploadedFiles(files, {
    allowedMimes: ['application/pdf', 'image/png', 'image/jpeg'],
    maxFiles: MAX_REQUEST_FILES,
    maxTotalBytes: MAX_REQUEST_TOTAL_BYTES,
  });

  const payloadHash = hashPayload({
    empresaId,
    datos: parsedData,
    archivos: validatedUploads.map((u) => ({
      nombre: u.nombreSeguro,
      tipoMime: u.tipoMime,
      bytes: u.bytes,
      sha256: u.sha256,
    })),
  });

  const writtenFiles = writeUploadedBuffersToDisk(validatedUploads);

  try {
    const result = await runIdempotentTransaction({
      actorId: actor.usuarioId,
      ambito: actor.ambito,
      method: 'POST',
      resourceKey,
      idempotencyKey,
      payloadHash,
      authorize: (db) => {
        assertEmpresaScope(actor, empresaId);
        if (!db.empresas.some((row) => row.id === empresaId && row.activa)) {
          throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'Empresa no disponible.' });
        }
      },
      execute: (db) => {
        const now = new Date().toISOString();
        db.contadores.solicitud += 1;
        const solicitudId = `sol-${randomUUID()}`;
        const codigo = `SOL-${String(db.contadores.solicitud).padStart(4, '0')}`;

        const archivoIds: string[] = [];
        const adjuntos: ArchivoPublico[] = [];

        for (const item of writtenFiles) {
          const archivo = persistConfirmedFileRecord(db, {
            actorId: actor.usuarioId,
            claveAlmacenamiento: item.claveAlmacenamiento,
            nombreSeguro: item.upload.nombreSeguro,
            tipoMime: item.upload.tipoMime,
            bytes: item.upload.bytes,
            sha256: item.upload.sha256,
            tipoRecurso: 'solicitud_adjunto',
            recursoId: solicitudId,
            empresaId,
            permisoLectura: 'comercial.solicitudes.leer',
          });
          archivoIds.push(archivo.id);
          adjuntos.push(toArchivoPublico(archivo));
        }

        const solicitud: SolicitudRecord = {
          id: solicitudId,
          codigo,
          empresaId,
          descripcion: parsedData.descripcion,
          cantidad: parsedData.cantidad,
          contacto: parsedData.contacto,
          referencia: parsedData.referencia,
          archivoIds,
          creadaPor: actor.usuarioId,
          creadaEn: now,
        };
        db.solicitudes.push(solicitud);

        const detail: SolicitudPublicaDetalle = {
          id: solicitud.id,
          codigo: solicitud.codigo,
          descripcion: solicitud.descripcion,
          cantidad: solicitud.cantidad,
          estado: 'recibida',
          creadaEn: solicitud.creadaEn,
          contacto: solicitud.contacto,
          referencia: solicitud.referencia,
          adjuntos,
        };

        return {
          status: 201,
          location: `${resourceKey}/${solicitud.id}`,
          data: detail,
        };
      },
    });

    // Si era un reintento idempotente, result no usó los archivos recién escritos -> limpiar duplicados
    if (result.data.adjuntos.length === writtenFiles.length) {
      const db = await readState();
      const persistedKeys = new Set(db.archivos.map((a) => a.claveAlmacenamiento));
      const orphanPaths = writtenFiles
        .filter((item) => !persistedKeys.has(item.claveAlmacenamiento))
        .map((item) => item.fullPath);
      cleanupFiles(orphanPaths);
    }

    return {
      status: result.status,
      location: result.location ?? `${resourceKey}/${result.data.id}`,
      data: result.data,
    };
  } catch (error) {
    cleanupFiles(writtenFiles.map((item) => item.fullPath));
    throw error;
  }
}

export async function listarSolicitudesPortal(
  actor: Actor,
  filters: { estado?: string },
  pagination: PaginationParams,
): Promise<{ items: SolicitudResumen[]; meta: PaginationMeta }> {
  if (actor.ambito !== 'cliente' || !actor.empresaId) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'Acceso reservado para clientes del portal.',
    });
  }
  requirePermission(actor, 'portal.solicitudes.leer');

  const db = await readState();
  const estadoFilter = filters.estado?.trim() || '';

  const list = db.solicitudes
    .filter((s) => s.empresaId === actor.empresaId)
    .map<SolicitudResumen>((s) => ({
      id: s.id,
      codigo: s.codigo,
      referencia: s.referencia,
      descripcion: s.descripcion,
      cantidad: s.cantidad,
      estado: deriveSolicitudEstado(db, s.id),
      creadaEn: s.creadaEn,
    }))
    .filter((s) => !estadoFilter || s.estado === estadoFilter)
    .sort((a, b) => b.creadaEn.localeCompare(a.creadaEn) || b.id.localeCompare(a.id));

  return paginateSlice(list, pagination);
}

export async function obtenerSolicitudPortal(
  actor: Actor,
  solicitudIdOrCodigo: string,
): Promise<SolicitudPublicaDetalle> {
  if (actor.ambito !== 'cliente' || !actor.empresaId) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'Acceso reservado para clientes del portal.',
    });
  }
  requirePermission(actor, 'portal.solicitudes.leer');

  const db = await readState();
  const solicitud = findSolicitudByIdOrCodigo(db, solicitudIdOrCodigo);
  if (!solicitud || solicitud.empresaId !== actor.empresaId) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La solicitud no existe o no pertenece a tu empresa.',
    });
  }

  return {
    id: solicitud.id,
    codigo: solicitud.codigo,
    descripcion: solicitud.descripcion,
    cantidad: solicitud.cantidad,
    estado: deriveSolicitudEstado(db, solicitud.id),
    creadaEn: solicitud.creadaEn,
    contacto: solicitud.contacto,
    referencia: solicitud.referencia,
    adjuntos: resolveSolicitudAttachments(db, solicitud),
  };
}

export async function listarSolicitudesComercial(
  actor: Actor,
  filters: { estado?: string; empresaId?: string },
  pagination: PaginationParams,
): Promise<{ items: SolicitudResumen[]; meta: PaginationMeta }> {
  requirePermission(actor, 'comercial.solicitudes.leer');
  const db = await readState();

  const estadoFilter = filters.estado?.trim() || '';
  const empresaFilter = filters.empresaId?.trim() || '';
  if (empresaFilter) {
    assertEmpresaScope(actor, empresaFilter);
  }

  const list = db.solicitudes
    .filter((s) => {
      if (!canAccessEmpresa(actor, s.empresaId)) return false;
      if (empresaFilter && s.empresaId !== empresaFilter) return false;
      return true;
    })
    .map<SolicitudResumen>((s) => {
      const emp = db.empresas.find((e) => e.id === s.empresaId);
      return {
        id: s.id,
        codigo: s.codigo,
        referencia: s.referencia,
        descripcion: s.descripcion,
        cantidad: s.cantidad,
        estado: deriveSolicitudEstado(db, s.id),
        creadaEn: s.creadaEn,
        empresaId: s.empresaId,
        empresaNombre: emp?.nombre ?? s.empresaId,
      };
    })
    .filter((s) => !estadoFilter || s.estado === estadoFilter)
    .sort((a, b) => b.creadaEn.localeCompare(a.creadaEn) || b.id.localeCompare(a.id));

  return paginateSlice(list, pagination);
}

export async function obtenerSolicitudComercial(
  actor: Actor,
  solicitudIdOrCodigo: string,
): Promise<SolicitudComercialDetalle> {
  requirePermission(actor, 'comercial.solicitudes.leer');
  const db = await readState();
  const solicitud = findSolicitudByIdOrCodigo(db, solicitudIdOrCodigo);
  if (!solicitud) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La solicitud no existe.',
    });
  }
  assertEmpresaScope(actor, solicitud.empresaId);

  const emp = db.empresas.find((e) => e.id === solicitud.empresaId);
  return {
    id: solicitud.id,
    codigo: solicitud.codigo,
    descripcion: solicitud.descripcion,
    cantidad: solicitud.cantidad,
    estado: deriveSolicitudEstado(db, solicitud.id),
    creadaEn: solicitud.creadaEn,
    contacto: solicitud.contacto,
    referencia: solicitud.referencia,
    adjuntos: resolveSolicitudAttachments(db, solicitud),
    empresaId: solicitud.empresaId,
    empresaNombre: emp?.nombre ?? solicitud.empresaId,
  };
}

export async function requirePortalRequestsActor() {
  return requireActorWithAmbito('cliente');
}
