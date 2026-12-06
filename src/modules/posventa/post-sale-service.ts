import { randomUUID } from 'node:crypto';
import type { Actor } from '@/server/auth/actor';
import {
  assertEmpresaScope,
  canAccessEmpresa,
  requirePermission,
} from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type {
  EstadoReportePosventa,
  EvaluacionPosventaRecord,
  FuenteReportePosventa,
  ReportePosventaRecord,
  ResultadoEvaluacionPosventa,
  SycloxDatabase,
  TipoReportePosventa,
} from '@/server/db/types';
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
import type { Tone } from '@/ui/primitives';

export interface ReportePublicoVista {
  id: string;
  codigo: string;
  tipo: TipoReportePosventa;
  fechaReporte: string;
  estado: EstadoReportePosventa;
  pedidoId: string | null;
  pedidoReferencia: string | null;
  componenteId: string | null;
  componenteNumeroParte: string | null;
  componenteNombre: string | null;
  entregaId: string | null;
  valoracion: number | null;
  observacion: string;
  horasUso: number | null;
  adjuntos: ArchivoPublico[];
  creadoEn: string;
  version: number;
}

export interface EvaluacionPosventaVista {
  id: string;
  reporteId: string;
  resultado: ResultadoEvaluacionPosventa;
  conclusion: string;
  recomendacion: string | null;
  especialistaId: string;
  especialistaNombre: string;
  evaluadaEn: string;
  versionRevisada: number;
}

export interface ReportePosventaVista extends ReportePublicoVista {
  canal: ReportePosventaRecord['canal'];
  fuente: FuenteReportePosventa;
  empresaId: string | null;
  empresaNombre: string;
  entregaReferencia: string | null;
  estadoVinculo: ReportePosventaRecord['estadoVinculo'];
  creadoPorNombre: string;
  evaluacionesCount: number;
  ultimaEvaluacion: EvaluacionPosventaVista | null;
}

export interface ReportePosventaDetalle extends ReportePosventaVista {
  evaluaciones: EvaluacionPosventaVista[];
}

export function estadoReporteLabel(estado: EstadoReportePosventa): { label: string; tone: Tone } {
  switch (estado) {
    case 'pendiente':
      return { label: 'Pendiente de evaluación', tone: 'warning' };
    case 'validado':
      return { label: 'Validado', tone: 'good' };
    case 'observado':
      return { label: 'Observado', tone: 'warning' };
    case 'rechazado':
      return { label: 'Rechazado', tone: 'danger' };
  }
}

export function resultadoEvaluacionLabel(
  resultado: ResultadoEvaluacionPosventa,
): { label: string; tone: Tone } {
  switch (resultado) {
    case 'validado':
      return { label: 'Validado', tone: 'good' };
    case 'observado':
      return { label: 'Observado', tone: 'warning' };
    case 'rechazado':
      return { label: 'Rechazado', tone: 'danger' };
    case 'aclaracion':
      return { label: 'Solicitar aclaración', tone: 'accent' };
  }
}

export function fuenteReporteLabel(fuente: FuenteReportePosventa): string {
  switch (fuente) {
    case 'portal_cliente':
      return 'Portal cliente';
    case 'correo':
      return 'Correo electrónico';
    case 'campo':
      return 'Comunicación de campo';
  }
}

export function tipoReporteLabel(tipo: TipoReportePosventa): string {
  switch (tipo) {
    case 'incidencia':
      return 'Incidencia';
    case 'encuesta':
      return 'Encuesta';
    case 'seguimiento':
      return 'Seguimiento interno';
  }
}

function assertClienteActor(actor: Actor): string {
  if (actor.ambito !== 'cliente' || !actor.empresaId) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'Acceso reservado para cuentas activas del portal de clientes.',
    });
  }
  return actor.empresaId;
}

function nextReporteCodigo(db: SycloxDatabase): string {
  const rows = db.reportesPosventa ?? [];
  let maxNum = Math.max(112, db.contadores.reporte ?? 112);
  for (const row of rows) {
    const match = /^REP-(\d+)$/i.exec(row.codigo.trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  db.contadores.reporte = next;
  return `REP-${String(next).padStart(4, '0')}`;
}

function findReporteByIdOrCodigo(
  db: SycloxDatabase,
  key: string,
): ReportePosventaRecord | null {
  const rows = db.reportesPosventa ?? [];
  const normalized = key.trim().toUpperCase();
  return (
    rows.find((r) => r.id === key) ??
    rows.find((r) => r.codigo.toUpperCase() === normalized) ??
    null
  );
}

function resolveReporteAttachments(
  db: SycloxDatabase,
  reporte: ReportePosventaRecord,
): ArchivoPublico[] {
  return reporte.archivoIds
    .map((id) => {
      const archivo = db.archivos.find((a) => a.id === id);
      const confirmed = db.vinculosArchivos.some(
        (v) =>
          v.archivoId === id &&
          v.tipoRecurso === 'reporte_adjunto' &&
          v.recursoId === reporte.id &&
          v.confirmado,
      );
      return archivo && confirmed ? toArchivoPublico(archivo) : null;
    })
    .filter((item): item is ArchivoPublico => item !== null);
}

function toReportePublicoVista(
  db: SycloxDatabase,
  reporte: ReportePosventaRecord,
): ReportePublicoVista {
  const pedido = reporte.pedidoId
    ? db.pedidosAceptados.find((p) => p.id === reporte.pedidoId)
    : null;
  const comp = reporte.componenteId
    ? db.componentes.find((c) => c.id === reporte.componenteId)
    : null;

  return {
    id: reporte.id,
    codigo: reporte.codigo,
    tipo: reporte.tipo,
    fechaReporte: reporte.fechaReporte,
    estado: reporte.estado,
    pedidoId: reporte.pedidoId,
    pedidoReferencia: pedido?.referencia ?? reporte.pedidoId,
    componenteId: reporte.componenteId,
    componenteNumeroParte: comp?.numeroParte ?? reporte.componenteId,
    componenteNombre: comp?.nombre ?? null,
    entregaId: reporte.entregaId,
    valoracion: reporte.valoracion,
    observacion: reporte.observacion,
    horasUso: reporte.horasUso,
    adjuntos: resolveReporteAttachments(db, reporte),
    creadoEn: reporte.creadoEn,
    version: reporte.version,
  };
}

function toEvaluacionVista(
  db: SycloxDatabase,
  ev: EvaluacionPosventaRecord,
): EvaluacionPosventaVista {
  const especialista = db.usuarios.find((u) => u.id === ev.especialistaId);
  return {
    id: ev.id,
    reporteId: ev.reporteId,
    resultado: ev.resultado,
    conclusion: ev.conclusion,
    recomendacion: ev.recomendacion,
    especialistaId: ev.especialistaId,
    especialistaNombre: especialista?.nombre ?? ev.especialistaId,
    evaluadaEn: ev.evaluadaEn,
    versionRevisada: ev.versionRevisada,
  };
}

function toReportePosventaDetalle(
  db: SycloxDatabase,
  reporte: ReportePosventaRecord,
): ReportePosventaDetalle {
  const pub = toReportePublicoVista(db, reporte);
  const empresa = reporte.empresaId
    ? db.empresas.find((e) => e.id === reporte.empresaId)
    : null;
  const entrega = reporte.entregaId
    ? db.entregas.find((e) => e.id === reporte.entregaId)
    : null;
  const creador = db.usuarios.find((u) => u.id === reporte.creadoPor);
  const evaluaciones = (db.evaluacionesPosventa ?? [])
    .filter((ev) => ev.reporteId === reporte.id)
    .sort((a, b) => b.evaluadaEn.localeCompare(a.evaluadaEn) || b.id.localeCompare(a.id))
    .map((ev) => toEvaluacionVista(db, ev));

  return {
    ...pub,
    canal: reporte.canal,
    fuente: reporte.fuente,
    empresaId: reporte.empresaId,
    empresaNombre: empresa?.nombre ?? (reporte.empresaId ? reporte.empresaId : 'Sin empresa vinculada'),
    entregaReferencia: entrega?.referencia ?? reporte.entregaId,
    estadoVinculo: reporte.estadoVinculo,
    creadoPorNombre: creador?.nombre ?? reporte.creadoPor,
    evaluacionesCount: evaluaciones.length,
    ultimaEvaluacion: evaluaciones[0] ?? null,
    evaluaciones,
  };
}

function parseOptionalHours(raw: unknown, errors: FieldError[]): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const parsed = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0) {
    errors.push({ campo: 'horasUso', mensaje: 'Las horas de uso deben ser un número mayor o igual a 0.' });
    return null;
  }
  return Math.round(parsed * 100) / 100;
}

function parseOptionalRating(
  raw: unknown,
  required: boolean,
  errors: FieldError[],
): number | null {
  if (raw === undefined || raw === null || raw === '') {
    if (required) {
      errors.push({ campo: 'valoracion', mensaje: 'La encuesta requiere una valoración entera de 1 a 5.' });
    }
    return null;
  }
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
    errors.push({ campo: 'valoracion', mensaje: 'La valoración debe ser un entero entre 1 y 5.' });
    return null;
  }
  return parsed;
}

function parseCreatePortalReporteData(raw: unknown): {
  tipo: 'encuesta' | 'incidencia';
  pedidoId: string | null;
  entregaId: string | null;
  componenteId: string | null;
  valoracion: number | null;
  observacion: string;
  horasUso: number | null;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'La parte "datos" del reporte debe ser un objeto JSON válido.',
    });
  }

  const input = raw as Record<string, unknown>;
  const errors: FieldError[] = [];

  const rawTipo = typeof input.tipo === 'string' ? input.tipo.trim().toLowerCase() : '';
  if (rawTipo !== 'encuesta' && rawTipo !== 'incidencia') {
    errors.push({ campo: 'tipo', mensaje: 'El tipo de reporte debe ser "incidencia" o "encuesta".' });
  }
  const tipo: 'encuesta' | 'incidencia' = rawTipo === 'encuesta' ? 'encuesta' : 'incidencia';

  const pedidoId =
    typeof input.pedidoId === 'string' && input.pedidoId.trim() ? input.pedidoId.trim() : null;
  const entregaId =
    typeof input.entregaId === 'string' && input.entregaId.trim() ? input.entregaId.trim() : null;
  const componenteId =
    typeof input.componenteId === 'string' && input.componenteId.trim()
      ? input.componenteId.trim()
      : null;

  if (!pedidoId && !entregaId) {
    errors.push({
      campo: 'pedidoId',
      mensaje: 'Selecciona el pedido o la entrega asociada a tu reporte.',
    });
  }

  const valoracion = parseOptionalRating(input.valoracion, tipo === 'encuesta', errors);
  const horasUso = parseOptionalHours(input.horasUso, errors);
  const rawObservacion = typeof input.observacion === 'string' ? input.observacion.trim() : '';

  if (tipo === 'incidencia' && !rawObservacion) {
    errors.push({
      campo: 'observacion',
      mensaje: 'Describe lo observado en el componente o pedido para registrar la incidencia.',
    });
  }

  if (errors.length > 0) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Los datos del reporte son inválidos.',
      errors,
    });
  }

  return {
    tipo,
    pedidoId,
    entregaId,
    componenteId,
    valoracion,
    observacion: rawObservacion || 'Encuesta de satisfacción registrada desde Portal cliente.',
    horasUso,
  };
}

export async function listarReportesPortal(
  actor: Actor,
  filters: { estado?: string },
  pagination: PaginationParams,
): Promise<{ items: ReportePublicoVista[]; meta: PaginationMeta }> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.reportes.leer');

  const db = await readState();
  const estadoFilter = filters.estado?.trim().toLowerCase() || '';

  const list = (db.reportesPosventa ?? [])
    .filter((r) => r.canal === 'portal' && r.empresaId === empresaId)
    .filter((r) => !estadoFilter || r.estado === estadoFilter)
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn) || b.id.localeCompare(a.id))
    .map((r) => toReportePublicoVista(db, r));

  return paginateSlice(list, pagination);
}

export async function obtenerReportePortal(
  actor: Actor,
  reporteIdOrCodigo: string,
): Promise<ReportePublicoVista> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.reportes.leer');

  const db = await readState();
  const reporte = findReporteByIdOrCodigo(db, reporteIdOrCodigo);
  if (!reporte || reporte.canal !== 'portal' || reporte.empresaId !== empresaId) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El reporte solicitado no existe o no pertenece a tu empresa.',
    });
  }

  return toReportePublicoVista(db, reporte);
}

export async function listarPedidosConEntregasPortal(actor: Actor): Promise<{
  id: string;
  referencia: string;
  estado: string;
  entregas: { id: string; componenteId: string; numeroParte: string; referencia: string }[];
}[]> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.pedidos.leer');

  const db = await readState();
  return db.pedidosAceptados
    .filter((p) => p.empresaId === empresaId)
    .sort((a, b) => b.fechaAceptacion.localeCompare(a.fechaAceptacion) || b.id.localeCompare(a.id))
    .map((p) => {
      const ordenes = db.ordenes.filter((o) => o.pedidoId === p.id);
      const entregasPedido = db.entregas.filter((e) => e.pedidoId === p.id && e.empresaId === empresaId);
      const estado =
        entregasPedido.length > 0 && (ordenes.length === 0 || ordenes.every((o) => o.estado === 'entregada'))
          ? 'entregado'
          : ordenes.some((o) =>
                o.estado === 'programada' ||
                o.estado === 'en_produccion' ||
                o.estado === 'pendiente_calidad' ||
                o.estado === 'entregada',
              )
            ? 'en_fabricacion'
            : 'aceptado';
      return {
        id: p.id,
        referencia: p.referencia,
        estado,
        entregas: entregasPedido.map((e) => {
          const comp = db.componentes.find((c) => c.id === e.componenteId);
          return {
            id: e.id,
            componenteId: e.componenteId,
            numeroParte: comp?.numeroParte ?? e.componenteId,
            referencia: e.referencia,
          };
        }),
      };
    });
}

export async function crearReportePortal(
  actor: Actor,
  rawDatos: unknown,
  files: File[],
  idempotencyKey: string,
): Promise<{ status: number; location: string; data: ReportePublicoVista }> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.reportes.crear');

  const parsed = parseCreatePortalReporteData(rawDatos);
  const validatedUploads = await validateUploadedFiles(files, {
    allowedMimes: ['application/pdf', 'image/png', 'image/jpeg'],
    maxFiles: MAX_REQUEST_FILES,
    maxTotalBytes: MAX_REQUEST_TOTAL_BYTES,
  });

  const payloadHash = hashPayload({
    empresaId,
    datos: parsed,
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
      resourceKey: '/api/v1/portal/reportes',
      idempotencyKey,
      payloadHash,
      authorize: (db) => {
        if (!db.empresas.some((e) => e.id === empresaId && e.activa)) {
          throw new DomainError({
            status: 404,
            code: 'RECURSO_NO_DISPONIBLE',
            detail: 'Empresa no disponible.',
          });
        }
        if (parsed.entregaId) {
          const entrega = db.entregas.find((e) => e.id === parsed.entregaId);
          if (!entrega || entrega.empresaId !== empresaId) {
            throw new DomainError({
              status: 404,
              code: 'RECURSO_NO_DISPONIBLE',
              detail: 'La entrega indicada no existe o no pertenece a tu empresa.',
            });
          }
          if (parsed.pedidoId) {
            const ped = db.pedidosAceptados.find(
              (p) =>
                p.id === parsed.pedidoId ||
                p.referencia.toUpperCase() === parsed.pedidoId!.toUpperCase(),
            );
            if (!ped || ped.id !== entrega.pedidoId) {
              throw new DomainError({
                status: 422,
                code: 'DATOS_INVALIDOS',
                detail: 'La entrega seleccionada no corresponde al pedido indicado.',
              });
            }
          }
        } else if (parsed.pedidoId) {
          const pedido = db.pedidosAceptados.find(
            (p) =>
              p.id === parsed.pedidoId ||
              p.referencia.toUpperCase() === parsed.pedidoId!.toUpperCase(),
          );
          if (!pedido || pedido.empresaId !== empresaId) {
            throw new DomainError({
              status: 404,
              code: 'RECURSO_NO_DISPONIBLE',
              detail: 'El pedido indicado no existe o no pertenece a tu empresa.',
            });
          }
        }
      },
      execute: (db) => {
        const now = new Date().toISOString();
        const fechaReporte = now.slice(0, 10);
        const reporteId = `rep-${randomUUID()}`;
        const codigo = nextReporteCodigo(db);

        let resolvedPedidoId: string | null = null;
        let resolvedEntregaId: string | null = null;
        let resolvedComponenteId: string | null = parsed.componenteId;
        let estadoVinculo: ReportePosventaRecord['estadoVinculo'] = 'pendiente';

        if (parsed.entregaId) {
          const entrega = db.entregas.find(
            (e) => e.id === parsed.entregaId && e.empresaId === empresaId,
          );
          if (entrega) {
            resolvedEntregaId = entrega.id;
            resolvedPedidoId = entrega.pedidoId;
            resolvedComponenteId = entrega.componenteId;
            estadoVinculo = 'vinculado';
          }
        } else if (parsed.pedidoId) {
          const pedido = db.pedidosAceptados.find(
            (p) =>
              p.empresaId === empresaId &&
              (p.id === parsed.pedidoId ||
                p.referencia.toUpperCase() === parsed.pedidoId!.toUpperCase()),
          );
          if (pedido) {
            resolvedPedidoId = pedido.id;
            const entregasPedido = db.entregas.filter(
              (e) =>
                e.pedidoId === pedido.id &&
                e.empresaId === empresaId &&
                (!parsed.componenteId || e.componenteId === parsed.componenteId),
            );
            if (entregasPedido.length >= 1) {
              resolvedEntregaId = entregasPedido[0].id;
              resolvedComponenteId = entregasPedido[0].componenteId;
              estadoVinculo = 'vinculado';
            } else if (!resolvedComponenteId) {
              resolvedComponenteId = pedido.items[0]?.componenteId ?? null;
            }
          }
        }

        const archivoIds: string[] = [];
        for (const item of writtenFiles) {
          const archivo = persistConfirmedFileRecord(db, {
            actorId: actor.usuarioId,
            claveAlmacenamiento: item.claveAlmacenamiento,
            nombreSeguro: item.upload.nombreSeguro,
            tipoMime: item.upload.tipoMime,
            bytes: item.upload.bytes,
            sha256: item.upload.sha256,
            tipoRecurso: 'reporte_adjunto',
            recursoId: reporteId,
            empresaId,
            permisoLectura: 'posventa.reportes.leer',
          });
          archivoIds.push(archivo.id);
        }

        const record: ReportePosventaRecord = {
          id: reporteId,
          codigo,
          canal: 'portal',
          fuente: 'portal_cliente',
          tipo: parsed.tipo,
          empresaId,
          pedidoId: resolvedPedidoId,
          entregaId: resolvedEntregaId,
          componenteId: resolvedComponenteId,
          fechaReporte,
          valoracion: parsed.valoracion,
          observacion: parsed.observacion,
          horasUso: parsed.horasUso,
          archivoIds,
          estadoVinculo,
          estado: 'pendiente',
          creadoPor: actor.usuarioId,
          creadoEn: now,
          version: 1,
        };

        db.reportesPosventa ??= [];
        db.reportesPosventa.push(record);

        const view = toReportePublicoVista(db, record);
        return {
          status: 201,
          location: `/api/v1/portal/reportes/${record.id}`,
          data: view,
        };
      },
    });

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
      location: result.location ?? `/api/v1/portal/reportes/${result.data.id}`,
      data: result.data,
    };
  } catch (error) {
    cleanupFiles(writtenFiles.map((item) => item.fullPath));
    throw error;
  }
}

export async function listarReportesPosventa(
  actor: Actor,
  filters: {
    empresaId?: string;
    componenteId?: string;
    estado?: string;
    fuente?: string;
  },
  pagination: PaginationParams,
): Promise<{ items: ReportePosventaVista[]; meta: PaginationMeta }> {
  requirePermission(actor, 'posventa.reportes.leer');

  const db = await readState();
  const empresaFilter = filters.empresaId?.trim() || '';
  const componenteFilter = filters.componenteId?.trim() || '';
  const estadoFilter = filters.estado?.trim().toLowerCase() || '';
  const fuenteFilter = filters.fuente?.trim().toLowerCase() || '';

  const list = (db.reportesPosventa ?? [])
    .filter((r) => (r.empresaId ? canAccessEmpresa(actor, r.empresaId) : actor.empresaId === null))
    .filter((r) => !empresaFilter || r.empresaId === empresaFilter)
    .filter((r) => !componenteFilter || r.componenteId === componenteFilter)
    .filter((r) => !estadoFilter || r.estado === estadoFilter)
    .filter((r) => !fuenteFilter || r.fuente === fuenteFilter)
    .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn) || b.id.localeCompare(a.id))
    .map((r) => toReportePosventaDetalle(db, r));

  return paginateSlice(list, pagination);
}

export async function obtenerReportePosventa(
  actor: Actor,
  reporteIdOrCodigo: string,
): Promise<ReportePosventaDetalle> {
  requirePermission(actor, 'posventa.reportes.leer');

  const db = await readState();
  const reporte = findReporteByIdOrCodigo(db, reporteIdOrCodigo);
  if (!reporte) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El reporte de posventa no existe.',
    });
  }

  if (reporte.empresaId) {
    assertEmpresaScope(actor, reporte.empresaId);
  } else if (actor.empresaId !== null) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El reporte solicitado no pertenece a tu ámbito.',
    });
  }

  return toReportePosventaDetalle(db, reporte);
}

function parseCreateInternalReporteData(raw: unknown): {
  fuente: FuenteReportePosventa;
  fechaReporte: string;
  observacion: string;
  horasUso: number | null;
  empresaId: string | null;
  pedidoId: string | null;
  entregaId: string | null;
  componenteId: string | null;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'La parte "datos" debe ser un objeto JSON válido.',
    });
  }

  const input = raw as Record<string, unknown>;
  const errors: FieldError[] = [];

  const rawFuente = typeof input.fuente === 'string' ? input.fuente.trim().toLowerCase() : '';
  const fuente: FuenteReportePosventa =
    rawFuente === 'correo'
      ? 'correo'
      : rawFuente === 'campo' || rawFuente === 'comunicacion de campo'
        ? 'campo'
        : rawFuente === 'portal_cliente' || rawFuente === 'portal cliente'
          ? 'portal_cliente'
          : 'campo';
  if (
    rawFuente &&
    rawFuente !== 'correo' &&
    rawFuente !== 'campo' &&
    rawFuente !== 'portal_cliente' &&
    rawFuente !== 'portal cliente' &&
    rawFuente !== 'comunicacion de campo'
  ) {
    errors.push({ campo: 'fuente', mensaje: 'Fuente de reporte no admitida.' });
  }

  const rawFecha =
    typeof input.fechaReporte === 'string' && input.fechaReporte.trim()
      ? input.fechaReporte.trim()
      : new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawFecha)) {
    errors.push({ campo: 'fechaReporte', mensaje: 'La fecha debe tener formato YYYY-MM-DD.' });
  }

  const observacion = typeof input.observacion === 'string' ? input.observacion.trim() : '';
  if (!observacion) {
    errors.push({ campo: 'observacion', mensaje: 'Las observaciones de campo son obligatorias.' });
  }

  const horasUso = parseOptionalHours(input.horasUso, errors);
  const empresaId =
    typeof input.empresaId === 'string' && input.empresaId.trim() ? input.empresaId.trim() : null;
  const pedidoId =
    typeof input.pedidoId === 'string' && input.pedidoId.trim() ? input.pedidoId.trim() : null;
  const entregaId =
    typeof input.entregaId === 'string' && input.entregaId.trim() ? input.entregaId.trim() : null;
  const componenteId =
    typeof input.componenteId === 'string' && input.componenteId.trim()
      ? input.componenteId.trim()
      : null;

  if (errors.length > 0) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Los datos del reporte interno son inválidos.',
      errors,
    });
  }

  return {
    fuente,
    fechaReporte: rawFecha,
    observacion,
    horasUso,
    empresaId,
    pedidoId,
    entregaId,
    componenteId,
  };
}

export async function crearReportePosventa(
  actor: Actor,
  rawDatos: unknown,
  files: File[],
  idempotencyKey: string,
): Promise<{ status: number; location: string; data: ReportePosventaDetalle }> {
  requirePermission(actor, 'posventa.reportes.crear');

  const parsed = parseCreateInternalReporteData(rawDatos);
  if (parsed.empresaId) {
    assertEmpresaScope(actor, parsed.empresaId);
  } else if (actor.empresaId !== null) {
    parsed.empresaId = actor.empresaId;
  }

  const validatedUploads = await validateUploadedFiles(files, {
    allowedMimes: ['application/pdf', 'image/png', 'image/jpeg'],
    maxFiles: MAX_REQUEST_FILES,
    maxTotalBytes: MAX_REQUEST_TOTAL_BYTES,
  });

  const payloadHash = hashPayload({
    datos: parsed,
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
      resourceKey: '/api/v1/posventa/reportes',
      idempotencyKey,
      payloadHash,
      authorize: (db) => {
        if (parsed.empresaId && !db.empresas.some((e) => e.id === parsed.empresaId)) {
          throw new DomainError({
            status: 404,
            code: 'RECURSO_NO_DISPONIBLE',
            detail: 'La empresa indicada no existe.',
          });
        }
      },
      execute: (db) => {
        const now = new Date().toISOString();
        const reporteId = `rep-${randomUUID()}`;
        const codigo = nextReporteCodigo(db);

        let empresaId = parsed.empresaId;
        let pedidoId: string | null = null;
        let entregaId: string | null = null;
        let componenteId: string | null = null;

        if (parsed.entregaId) {
          const ent = db.entregas.find((e) => e.id === parsed.entregaId);
          if (ent && (!empresaId || ent.empresaId === empresaId)) {
            entregaId = ent.id;
            empresaId = empresaId ?? ent.empresaId;
            pedidoId = ent.pedidoId;
            componenteId = ent.componenteId;
          }
        }
        if (!pedidoId && parsed.pedidoId) {
          const ped = db.pedidosAceptados.find(
            (p) =>
              p.id === parsed.pedidoId ||
              p.referencia.toUpperCase() === parsed.pedidoId!.toUpperCase(),
          );
          if (ped && (!empresaId || ped.empresaId === empresaId)) {
            pedidoId = ped.id;
            empresaId = empresaId ?? ped.empresaId;
            componenteId = ped.items[0]?.componenteId ?? null;
          }
        }
        if (!componenteId && parsed.componenteId) {
          const comp = db.componentes.find(
            (c) =>
              c.id === parsed.componenteId ||
              c.numeroParte.toUpperCase() === parsed.componenteId!.toUpperCase(),
          );
          if (comp) componenteId = comp.id;
        }

        const archivoIds: string[] = [];
        for (const item of writtenFiles) {
          const archivo = persistConfirmedFileRecord(db, {
            actorId: actor.usuarioId,
            claveAlmacenamiento: item.claveAlmacenamiento,
            nombreSeguro: item.upload.nombreSeguro,
            tipoMime: item.upload.tipoMime,
            bytes: item.upload.bytes,
            sha256: item.upload.sha256,
            tipoRecurso: 'reporte_adjunto',
            recursoId: reporteId,
            empresaId,
            permisoLectura: 'posventa.reportes.leer',
          });
          archivoIds.push(archivo.id);
        }

        const record: ReportePosventaRecord = {
          id: reporteId,
          codigo,
          canal: 'interno',
          fuente: parsed.fuente,
          tipo: 'seguimiento',
          empresaId,
          pedidoId,
          entregaId,
          componenteId,
          fechaReporte: parsed.fechaReporte,
          valoracion: null,
          observacion: parsed.observacion,
          horasUso: parsed.horasUso,
          archivoIds,
          estadoVinculo: entregaId ? 'vinculado' : 'pendiente',
          estado: 'pendiente',
          creadoPor: actor.usuarioId,
          creadoEn: now,
          version: 1,
        };

        db.reportesPosventa ??= [];
        db.reportesPosventa.push(record);

        return {
          status: 201,
          location: `/api/v1/posventa/reportes/${record.id}`,
          data: toReportePosventaDetalle(db, record),
        };
      },
    });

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
      location: result.location ?? `/api/v1/posventa/reportes/${result.data.id}`,
      data: result.data,
    };
  } catch (error) {
    cleanupFiles(writtenFiles.map((item) => item.fullPath));
    throw error;
  }
}

export async function listarEvaluacionesPosventa(
  actor: Actor,
  reporteIdOrCodigo: string,
  pagination: PaginationParams,
): Promise<{ items: EvaluacionPosventaVista[]; meta: PaginationMeta }> {
  requirePermission(actor, 'posventa.evaluaciones.leer');

  const db = await readState();
  const reporte = findReporteByIdOrCodigo(db, reporteIdOrCodigo);
  if (!reporte) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El reporte de posventa no existe.',
    });
  }
  if (reporte.empresaId) {
    assertEmpresaScope(actor, reporte.empresaId);
  } else if (actor.empresaId !== null) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El reporte solicitado no pertenece a tu ámbito.',
    });
  }

  const items = (db.evaluacionesPosventa ?? [])
    .filter((ev) => ev.reporteId === reporte.id)
    .sort((a, b) => b.evaluadaEn.localeCompare(a.evaluadaEn) || b.id.localeCompare(a.id))
    .map((ev) => toEvaluacionVista(db, ev));

  return paginateSlice(items, pagination);
}

export async function crearEvaluacionPosventa(
  actor: Actor,
  reporteIdOrCodigo: string,
  rawBody: unknown,
  idempotencyKey: string | null,
): Promise<{
  status: number;
  data: {
    evaluacion: EvaluacionPosventaVista;
    estadoReporte: EstadoReportePosventa;
    version: number;
  };
}> {
  requirePermission(actor, 'posventa.evaluaciones.crear');

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'El cuerpo de la evaluación debe ser un objeto JSON válido.',
    });
  }

  const input = rawBody as Record<string, unknown>;
  const errors: FieldError[] = [];

  const resultadoRaw = typeof input.resultado === 'string' ? input.resultado.trim().toLowerCase() : '';
  const validResults: readonly ResultadoEvaluacionPosventa[] = [
    'validado',
    'observado',
    'rechazado',
    'aclaracion',
  ];
  if (!validResults.includes(resultadoRaw as ResultadoEvaluacionPosventa)) {
    errors.push({
      campo: 'resultado',
      mensaje: 'Resultado inválido. Debe ser validado, observado, rechazado o aclaracion.',
    });
  }
  const resultado = resultadoRaw as ResultadoEvaluacionPosventa;

  const conclusion = typeof input.conclusion === 'string' ? input.conclusion.trim() : '';
  if (!conclusion) {
    errors.push({ campo: 'conclusion', mensaje: 'La conclusión de la evaluación es obligatoria.' });
  }

  const rawRec =
    typeof input.recomendacion === 'string' ? input.recomendacion.trim() || null : null;
  if (rawRec && resultado !== 'validado') {
    errors.push({
      campo: 'recomendacion',
      mensaje: 'Solo una evaluación con resultado "validado" admite recomendación técnica.',
    });
  }

  const versionEsperada =
    typeof input.versionEsperada === 'number'
      ? input.versionEsperada
      : Number(input.versionEsperada);
  if (!Number.isInteger(versionEsperada) || versionEsperada < 1) {
    errors.push({ campo: 'versionEsperada', mensaje: 'Indica una versión esperada válida.' });
  }

  if (errors.length > 0) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Los datos de la evaluación son inválidos.',
      errors,
    });
  }

  const preDb = await readState();
  const preReporte = findReporteByIdOrCodigo(preDb, reporteIdOrCodigo);
  if (!preReporte) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El reporte de posventa no existe.',
    });
  }

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: `/api/v1/posventa/reportes/${preReporte.id}/evaluaciones`,
    idempotencyKey,
    payloadHash: hashPayload({
      reporteId: preReporte.id,
      resultado,
      conclusion,
      recomendacion: rawRec,
      versionEsperada,
    }),
    authorize: (db) => {
      const reporte = db.reportesPosventa?.find((r) => r.id === preReporte.id);
      if (!reporte) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'El reporte de posventa no existe.',
        });
      }
      if (reporte.empresaId) {
        assertEmpresaScope(actor, reporte.empresaId);
      } else if (actor.empresaId !== null) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'El reporte solicitado no pertenece a tu ámbito.',
        });
      }
      if (reporte.version !== versionEsperada) {
        throw new DomainError({
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: `El reporte fue actualizado (versión actual v${reporte.version}). Recarga antes de evaluar.`,
        });
      }
    },
    execute: (db) => {
      const reporte = db.reportesPosventa!.find((r) => r.id === preReporte.id)!;
      const now = new Date().toISOString();
      const evRecord: EvaluacionPosventaRecord = {
        id: `eval-${randomUUID()}`,
        reporteId: reporte.id,
        resultado,
        conclusion,
        recomendacion: rawRec,
        especialistaId: actor.usuarioId,
        evaluadaEn: now,
        versionRevisada: reporte.version,
      };
      db.evaluacionesPosventa ??= [];
      db.evaluacionesPosventa.push(evRecord);

      if (resultado === 'validado' || resultado === 'observado' || resultado === 'rechazado') {
        reporte.estado = resultado;
      }
      reporte.version += 1;

      return {
        status: 201,
        data: {
          evaluacion: toEvaluacionVista(db, evRecord),
          estadoReporte: reporte.estado,
          version: reporte.version,
        },
      };
    },
  });
}

export async function readMultipartReportPayload(
  request: Request,
): Promise<{ rawDatos: unknown; files: File[] }> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    throw new DomainError({
      status: 415,
      code: 'FORMATO_NO_ADMITIDO',
      detail:
        'El reporte debe enviarse como multipart/form-data con la parte "datos" y archivos opcionales.',
    });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    throw new DomainError({
      status: 400,
      code: 'PETICION_INVALIDA',
      detail: 'El formulario multipart no pudo ser leído.',
    });
  }

  const datosPart = formData.get('datos');
  if (typeof datosPart !== 'string') {
    throw new DomainError({
      status: 400,
      code: 'PETICION_INVALIDA',
      detail: 'Falta la parte JSON "datos" en el formulario multipart.',
    });
  }

  let rawDatos: unknown;
  try {
    rawDatos = JSON.parse(datosPart);
  } catch {
    throw new DomainError({
      status: 400,
      code: 'PETICION_INVALIDA',
      detail: 'La parte "datos" no contiene JSON válido.',
    });
  }

  const files = formData
    .getAll('archivos')
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);

  return { rawDatos, files };
}

export async function listarCatalogoFormularioPosventa(actor: Actor): Promise<{
  empresas: { id: string; nombre: string }[];
  pedidos: { id: string; referencia: string; empresaId: string }[];
  componentes: { id: string; numeroParte: string; nombre: string }[];
}> {
  requirePermission(actor, 'posventa.reportes.crear');
  const db = await readState();

  const empresas = db.empresas
    .filter((e) => e.activa && canAccessEmpresa(actor, e.id))
    .map((e) => ({ id: e.id, nombre: e.nombre }));
  const pedidos = db.pedidosAceptados
    .filter((p) => canAccessEmpresa(actor, p.empresaId))
    .map((p) => ({ id: p.id, referencia: p.referencia, empresaId: p.empresaId }));
  const componentes = db.componentes.map((c) => ({
    id: c.id,
    numeroParte: c.numeroParte,
    nombre: c.nombre,
  }));

  return { empresas, pedidos, componentes };
}
