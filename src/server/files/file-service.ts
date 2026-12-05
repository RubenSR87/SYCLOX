import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getFilesDir, readState } from '../db/storage';
import type {
  ArchivoPrivadoRecord,
  PermisoCodigo,
  SycloxDatabase,
  TipoRecursoArchivo,
  VinculoArchivoRecord,
} from '../db/types';
import type { Actor } from '../auth/actor';
import { canAccessEmpresa, hasPermission } from '../auth/guards';
import { DomainError } from '../http/problem';

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB
export const MAX_REQUEST_TOTAL_BYTES = 20 * 1024 * 1024; // 20 MiB
export const MAX_REQUEST_FILES = 5;

export interface ValidatedUpload {
  buffer: Buffer;
  nombreSeguro: string;
  tipoMime: 'application/pdf' | 'image/png' | 'image/jpeg';
  bytes: number;
  sha256: string;
}

export interface ArchivoPublico {
  id: string;
  nombre: string;
  tipoMime: string;
  bytes: number;
}

export function sanitizeFileName(rawName: string): string {
  const base = path.basename(rawName || 'archivo').replace(/[^\w.\-() ]+/g, '_').trim();
  return (base || 'archivo').slice(0, 120);
}

function detectMimeByContent(buffer: Buffer): 'application/pdf' | 'image/png' | 'image/jpeg' | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

export async function validateUploadedFiles(
  files: File[],
  options: {
    allowedMimes: readonly ('application/pdf' | 'image/png' | 'image/jpeg')[];
    maxFiles: number;
    maxTotalBytes: number;
  },
): Promise<ValidatedUpload[]> {
  if (files.length > options.maxFiles) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: `Se admite como máximo ${options.maxFiles} archivos por envío.`,
      errors: [{ campo: 'archivos', mensaje: `Máximo ${options.maxFiles} archivos.` }],
    });
  }

  let totalBytes = 0;
  const validated: ValidatedUpload[] = [];

  for (const file of files) {
    if (file.size <= 0) {
      throw new DomainError({
        status: 422,
        code: 'DATOS_INVALIDOS',
        detail: `El archivo "${file.name}" está vacío.`,
        errors: [{ campo: 'archivos', mensaje: 'No se permiten archivos vacíos.' }],
      });
    }

    if (file.size > MAX_FILE_BYTES) {
      throw new DomainError({
        status: 413,
        code: 'ARCHIVO_DEMASIADO_GRANDE',
        detail: `El archivo "${file.name}" supera el límite de 10 MiB.`,
      });
    }

    totalBytes += file.size;
    if (totalBytes > options.maxTotalBytes) {
      throw new DomainError({
        status: 413,
        code: 'ARCHIVO_DEMASIADO_GRANDE',
        detail: 'El tamaño total de los archivos adjuntos supera el límite de 20 MiB.',
      });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const detectedMime = detectMimeByContent(buffer);

    if (!detectedMime || !options.allowedMimes.includes(detectedMime)) {
      throw new DomainError({
        status: 415,
        code: 'FORMATO_NO_ADMITIDO',
        detail: `El archivo "${file.name}" no tiene un formato admitido (${options.allowedMimes.join(', ')}).`,
      });
    }

    validated.push({
      buffer,
      nombreSeguro: sanitizeFileName(file.name),
      tipoMime: detectedMime,
      bytes: buffer.byteLength,
      sha256: createHash('sha256').update(buffer).digest('hex'),
    });
  }

  return validated;
}

export function writeUploadedBuffersToDisk(uploads: ValidatedUpload[]): Array<{
  upload: ValidatedUpload;
  claveAlmacenamiento: string;
  fullPath: string;
}> {
  const filesDir = getFilesDir();
  fs.mkdirSync(filesDir, { recursive: true });
  const written: Array<{ upload: ValidatedUpload; claveAlmacenamiento: string; fullPath: string }> = [];

  try {
    for (const upload of uploads) {
      const ext =
        upload.tipoMime === 'application/pdf'
          ? '.pdf'
          : upload.tipoMime === 'image/png'
            ? '.png'
            : '.jpg';
      const claveAlmacenamiento = `${randomUUID()}${ext}`;
      const fullPath = path.join(filesDir, claveAlmacenamiento);
      fs.writeFileSync(fullPath, upload.buffer);
      written.push({ upload, claveAlmacenamiento, fullPath });
    }
    return written;
  } catch (error) {
    cleanupFiles(written.map((item) => item.fullPath));
    throw error;
  }
}

export function cleanupFiles(paths: string[]): void {
  for (const filePath of paths) {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignorar fallos de limpieza en ruta temporal
    }
  }
}

export function persistConfirmedFileRecord(
  db: SycloxDatabase,
  params: {
    actorId: string;
    claveAlmacenamiento: string;
    nombreSeguro: string;
    tipoMime: string;
    bytes: number;
    sha256: string;
    tipoRecurso: TipoRecursoArchivo;
    recursoId: string;
    empresaId: string | null;
    permisoLectura: PermisoCodigo;
  },
): ArchivoPrivadoRecord {
  const now = new Date().toISOString();
  const archivo: ArchivoPrivadoRecord = {
    id: `arq-${randomUUID()}`,
    claveAlmacenamiento: params.claveAlmacenamiento,
    nombreSeguro: params.nombreSeguro,
    tipoMime: params.tipoMime,
    bytes: params.bytes,
    sha256: params.sha256,
    creadoPor: params.actorId,
    creadoEn: now,
  };
  const vinculo: VinculoArchivoRecord = {
    id: `vin-${randomUUID()}`,
    archivoId: archivo.id,
    tipoRecurso: params.tipoRecurso,
    recursoId: params.recursoId,
    empresaId: params.empresaId,
    permisoLectura: params.permisoLectura,
    confirmado: true,
    vinculadoPor: params.actorId,
    vinculadoEn: now,
  };
  db.archivos.push(archivo);
  db.vinculosArchivos.push(vinculo);
  return archivo;
}

export function linkExistingFileToResource(
  db: SycloxDatabase,
  actor: Actor,
  params: {
    archivoId: string;
    tipoRecurso: TipoRecursoArchivo;
    recursoId: string;
    empresaId: string | null;
    permisoLectura: PermisoCodigo;
  },
): ArchivoPrivadoRecord {
  const archivo = db.archivos.find((item) => item.id === params.archivoId);
  if (!archivo) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El archivo referenciado no existe.',
    });
  }

  const confirmedLinks = db.vinculosArchivos.filter(
    (v) => v.archivoId === params.archivoId && v.confirmado,
  );
  const authorizedOrigin = confirmedLinks.some(
    (v) => canAccessEmpresa(actor, v.empresaId) && hasPermission(actor, v.permisoLectura),
  );
  if (!authorizedOrigin) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'No tienes autorización sobre el archivo de origen.',
    });
  }

  db.vinculosArchivos.push({
    id: `vin-${randomUUID()}`,
    archivoId: archivo.id,
    tipoRecurso: params.tipoRecurso,
    recursoId: params.recursoId,
    empresaId: params.empresaId,
    permisoLectura: params.permisoLectura,
    confirmado: true,
    vinculadoPor: actor.usuarioId,
    vinculadoEn: new Date().toISOString(),
  });

  return archivo;
}

export function toArchivoPublico(archivo: ArchivoPrivadoRecord): ArchivoPublico {
  return {
    id: archivo.id,
    nombre: archivo.nombreSeguro,
    tipoMime: archivo.tipoMime,
    bytes: archivo.bytes,
  };
}

function canActorReadLink(actor: Actor, link: VinculoArchivoRecord): boolean {
  if (!link.confirmado) return false;
  if (actor.ambito === 'cliente') {
    if (link.empresaId !== actor.empresaId) return false;
    if (link.tipoRecurso === 'solicitud_adjunto') {
      return hasPermission(actor, 'portal.solicitudes.leer');
    }
    if (link.tipoRecurso === 'reporte_adjunto') {
      return hasPermission(actor, 'portal.reportes.leer');
    }
    return false;
  }

  if (!canAccessEmpresa(actor, link.empresaId)) return false;
  return hasPermission(actor, link.permisoLectura);
}

function isLinkInActorScope(actor: Actor, link: VinculoArchivoRecord): boolean {
  if (!link.confirmado) return false;
  if (actor.ambito === 'cliente') {
    if (link.empresaId !== actor.empresaId) return false;
    return link.tipoRecurso === 'solicitud_adjunto' || link.tipoRecurso === 'reporte_adjunto';
  }
  return canAccessEmpresa(actor, link.empresaId);
}

export function canReadAssignedPlan(db: SycloxDatabase, actor: Actor, archivoId: string, operacionId: string) {
  if (actor.ambito !== 'interno' || !hasPermission(actor, 'catalogo.planos.asignados.leer')) return false;
  const operation = db.operaciones.find((row) => row.id === operacionId && row.operarioId === actor.usuarioId);
  if (db.instruccionesOperacion?.some((row) => row.operacionId === operacionId)) return false;
  const order = operation && db.ordenes.find((row) => row.id === operation.ordenId);
  if (!order || order.estado === 'entregada' || !canAccessEmpresa(actor, order.empresaId)) return false;
  const component = db.componentes.find((row) => row.id === order.componenteId);
  return component?.planoVigente?.archivoId === archivoId && db.vinculosArchivos.some((link) =>
    link.confirmado && link.archivoId === archivoId && link.tipoRecurso === 'plano_componente' &&
    link.recursoId === component.id && (link.empresaId === null || link.empresaId === order.empresaId),
  );
}

export async function readAuthorizedFile(
  actor: Actor,
  archivoId: string,
  operacionId?: string,
): Promise<{
  archivo: ArchivoPrivadoRecord;
  content: Buffer;
}> {
  const db = await readState();
  const archivo = db.archivos.find((item) => item.id === archivoId);
  if (!archivo) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El archivo solicitado no está disponible.',
    });
  }

  const confirmedLinks = db.vinculosArchivos.filter(
    (link) => link.archivoId === archivoId && link.confirmado,
  );
  if (confirmedLinks.length === 0) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El archivo solicitado no está disponible.',
    });
  }

  const assigned = operacionId !== undefined && canReadAssignedPlan(db, actor, archivoId, operacionId);
  if (operacionId !== undefined && !assigned) {
    throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'Plano no disponible para la asignación.' });
  }
  const inScopeLinks = confirmedLinks.filter((link) => isLinkInActorScope(actor, link));
  if (!assigned && inScopeLinks.length === 0) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El archivo solicitado no está disponible en tu ámbito.',
    });
  }

  const permitted = assigned || inScopeLinks.some((link) => canActorReadLink(actor, link));
  if (!permitted) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'No cuentas con el permiso requerido para descargar este archivo.',
    });
  }

  const fullPath = path.join(getFilesDir(), archivo.claveAlmacenamiento);
  if (!fs.existsSync(fullPath)) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El contenido del archivo no se encuentra disponible en almacenamiento.',
    });
  }

  return {
    archivo,
    content: fs.readFileSync(fullPath),
  };
}
