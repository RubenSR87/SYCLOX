import { randomUUID } from 'node:crypto';
import { operationClock } from '@/modules/produccion/operation-events-service';
import { requireScopedOrder, toOrdenListadoItem } from '@/modules/produccion/orders-service';
import type { Actor } from '@/server/auth/actor';
import { canAccessEmpresa, hasPermission, requirePermission } from '@/server/auth/guards';
import { readState, withTransaction } from '@/server/db/storage';
import type { EntregaRecord, InspeccionRecord, OrdenRecord, SycloxDatabase } from '@/server/db/types';
import {
  cleanupFiles, linkExistingFileToResource, persistConfirmedFileRecord, toArchivoPublico,
  writeUploadedBuffersToDisk, type ValidatedUpload,
} from '@/server/files/file-service';
import { hashPayload, runIdempotentTransaction } from '@/server/http/idempotency';
import { DomainError } from '@/server/http/problem';
import { paginateSlice, type PaginationParams } from '@/server/http/response';
import type { EntregaClienteVista, InspeccionVista, LiberacionVista, MedicionInspeccion, RecepcionVista } from './quality-port';

function invalid(detail: string): never {
  throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail });
}

function conflict(code: string, detail: string): never {
  throw new DomainError({ status: 409, code, detail });
}

function missing(): never {
  throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'Recurso no disponible.' });
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function positive(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) invalid('Se requiere un entero positivo.');
  return value;
}

function outcome(value: unknown): InspeccionRecord['resultado'] {
  if (value !== 'conforme' && value !== 'observada' && value !== 'no_conforme') invalid('Resultado inválido.');
  return value;
}

function version(actual: number, expected: number) {
  if (actual !== expected) conflict('VERSION_DESACTUALIZADA', 'El registro fue modificado. Recarga antes de continuar.');
}

function touchOrder(order: OrdenRecord | undefined, actor: Actor, now: string) {
  if (!order) return null;
  order.actualizadaPor = actor.usuarioId;
  order.actualizadaEn = now;
  return ++order.version;
}

function openOrder(order: OrdenRecord | undefined) {
  if (order?.estado === 'entregada') conflict('ESTADO_NO_PERMITE', 'La orden está entregada.');
}

function findInspection(db: SycloxDatabase, actor: Actor, id: string) {
  const inspection = db.inspecciones.find((row) => row.id === id);
  if (!inspection) missing();
  const order = inspection.ordenId ? requireScopedOrder(db, actor, inspection.ordenId) : undefined;
  return { inspection, order };
}

function releases(db: SycloxDatabase, inspectionId: string) {
  return (db.liberaciones ?? []).filter((row) => row.inspeccionId === inspectionId);
}

function assertFileScope(db: SycloxDatabase, fileId: string, companyId: string | null) {
  if (!db.vinculosArchivos.some((link) => link.confirmado && link.archivoId === fileId && link.empresaId === companyId)) {
    missing();
  }
}

function sum(rows: readonly { cantidad: number }[]) {
  return rows.reduce((total, row) => total + row.cantidad, 0);
}

function toView(db: SycloxDatabase, actor: Actor, row: InspeccionRecord): InspeccionVista {
  const { certificadoArchivoId, ...publicRow } = row;
  const file = db.archivos.find((item) => item.id === certificadoArchivoId);
  const order = db.ordenes.find((item) => item.id === row.ordenId);
  const certificado = file && hasPermission(actor, 'calidad.certificados.leer') ? toArchivoPublico(file) : null;
  return {
    ...publicRow, loteCodigo: row.loteCodigo ?? null, cantidadInspeccionada: row.cantidadInspeccionada ?? null,
    mediciones: row.mediciones ?? [], certificado, certificadoEstado: certificado ? 'disponible' : 'pendiente',
    numeroOrden: order?.numeroOrden, numeroParte: db.componentes.find((item) => item.id === row.componenteId)?.numeroParte,
    versionOrden: order?.version, liberadoTotal: sum(releases(db, row.id)),
  };
}

export async function listarInspecciones(actor: Actor, filters: URLSearchParams, pagination: PaginationParams) {
  requirePermission(actor, 'calidad.inspecciones.leer');
  const db = await readState();
  const key = filters.get('ordenId');
  const orderId = key ? requireScopedOrder(db, actor, key).id : null;
  const componenteId = filters.get('componenteId');
  const filter = filters.get('resultado');
  if (filter) outcome(filter);
  const visible = new Set(db.ordenes.filter((order) => canAccessEmpresa(actor, order.empresaId)).map((order) => order.id));
  const rows = db.inspecciones.filter((row) => (!row.ordenId || visible.has(row.ordenId)) &&
    (!orderId || row.ordenId === orderId) && (!componenteId || row.componenteId === componenteId) &&
    (!filter || row.resultadoEfectivo === filter));
  rows.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  return paginateSlice(rows.map((row) => toView(db, actor, row)), pagination);
}

export async function obtenerInspeccion(actor: Actor, id: string) {
  requirePermission(actor, 'calidad.inspecciones.leer');
  const db = await readState();
  return toView(db, actor, findInspection(db, actor, id).inspection);
}

export async function vincularCertificado(
  actor: Actor, id: string, rawVersion: unknown, source: { archivoId: string } | { upload: ValidatedUpload },
) {
  requirePermission(actor, 'calidad.certificados.editar');
  const expected = positive(rawVersion);
  let writtenPath: string | undefined;
  try {
    return await withTransaction((db) => {
      const { inspection, order } = findInspection(db, actor, id);
      version(inspection.version, expected);
      const link = {
        tipoRecurso: 'certificado_calidad' as const, recursoId: id, empresaId: order?.empresaId ?? null,
        permisoLectura: 'calidad.certificados.leer' as const,
      };
      let file;
      if ('upload' in source) {
        const [written] = writeUploadedBuffersToDisk([source.upload]);
        writtenPath = written.fullPath;
        file = persistConfirmedFileRecord(db, {
          ...link, actorId: actor.usuarioId, claveAlmacenamiento: written.claveAlmacenamiento,
          nombreSeguro: source.upload.nombreSeguro, tipoMime: source.upload.tipoMime,
          bytes: source.upload.bytes, sha256: source.upload.sha256,
        });
      } else {
        if (!source.archivoId.trim()) invalid('El certificado requiere archivo.');
        assertFileScope(db, source.archivoId, link.empresaId);
        file = linkExistingFileToResource(db, actor, { ...link, archivoId: source.archivoId });
      }
      inspection.certificadoArchivoId = file.id;
      inspection.version++;
      return toView(db, actor, inspection);
    });
  } catch (error) {
    if (writtenPath) cleanupFiles([writtenPath]);
    throw error;
  }
}

function readMeasurements(raw: unknown): MedicionInspeccion[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 100) invalid('Mediciones inválidas.');
  return raw.map((entry) => {
    if (!entry || typeof entry !== 'object') invalid('Medición inválida.');
    const caracteristica = text(entry.caracteristica);
    const valor = text(entry.valor);
    const unidad = text(entry.unidad);
    const tolerance = (value: unknown) => value === undefined ? undefined : text(value);
    const toleranciaMin = tolerance(entry.toleranciaMin);
    const toleranciaMax = tolerance(entry.toleranciaMax);
    if (!caracteristica || !unidad || ![valor, toleranciaMin, toleranciaMax].every((value) =>
      value === undefined || /^-?\d+(\.\d+)?$/.test(value),
    )) invalid('Cada medición requiere característica, unidad y valores decimales.');
    if (toleranciaMin !== undefined && toleranciaMax !== undefined && Number(toleranciaMin) > Number(toleranciaMax)) {
      invalid('La tolerancia mínima supera a la máxima.');
    }
    return { caracteristica, valor, unidad, toleranciaMin, toleranciaMax };
  });
}

export async function crearInspeccion(actor: Actor, input: Record<string, unknown>, key: string | null) {
  requirePermission(actor, 'calidad.inspecciones.crear');
  const ordenId = text(input.ordenId);
  const componenteId = text(input.componenteId);
  const fecha = text(input.fecha);
  const resultado = outcome(input.resultado);
  const observacion = text(input.observacion);
  const loteCodigo = text(input.loteCodigo).toUpperCase() || null;
  const cantidadInspeccionada = input.cantidadInspeccionada === undefined ? null : positive(input.cantidadInspeccionada);
  const mediciones = readMeasurements(input.mediciones);
  if ((!ordenId && !componenteId) || (ordenId && (!loteCodigo || cantidadInspeccionada === null)) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !Number.isFinite(Date.parse(fecha)) ||
      new Date(fecha).toISOString().slice(0, 10) !== fecha) invalid('Indica una fecha válida y el recurso a inspeccionar. Las órdenes requieren lote y cantidad.');

  return runIdempotentTransaction({
    actorId: actor.usuarioId, ambito: actor.ambito, method: 'POST', resourceKey: 'calidad/inspecciones',
    idempotencyKey: key, payloadHash: hashPayload({ ordenId, componenteId, fecha, resultado, observacion, loteCodigo, cantidadInspeccionada, mediciones }),
    authorize: (db) => { if (ordenId) requireScopedOrder(db, actor, ordenId); },
    execute(db) {
      const order = ordenId ? requireScopedOrder(db, actor, ordenId) : undefined;
      const component = order?.componenteId ?? componenteId;
      if ((componenteId && componenteId !== component) || !db.componentes.some((item) => item.id === component)) {
        invalid('El componente no corresponde al recurso inspeccionado.');
      }
      openOrder(order);
      if (order) {
        if (!order.operacionFinalId || operationClock(db, order.operacionFinalId).estado !== 'finalizada') {
          conflict('ESTADO_NO_PERMITE', 'La operación final debe estar cerrada.');
        }
        const existing = db.inspecciones.filter((row) => row.ordenId === order.id);
        if (existing.some((row) => row.loteCodigo === loteCodigo)) conflict('LOTE_DUPLICADO', 'El lote ya fue inspeccionado.');
        const inspected = existing.reduce((total, row) => total + (row.cantidadInspeccionada ?? 0), 0);
        if (inspected + cantidadInspeccionada! > order.cantidad - order.saldo) conflict('SALDO_INSUFICIENTE', 'La inspección excede la cantidad procesada disponible.');
      }
      const row: InspeccionRecord = {
        id: `insp-${randomUUID()}`, ordenId: order?.id ?? null, componenteId: component,
        operacionId: order?.operacionFinalId ?? null,
        loteCodigo, cantidadInspeccionada, mediciones, fecha, responsableId: actor.usuarioId,
        observacion, resultado, resultadoEfectivo: resultado, certificadoArchivoId: null, version: 1,
      };
      db.inspecciones.push(row);
      touchOrder(order, actor, new Date().toISOString());
      return { status: 201, data: toView(db, actor, row), location: `/api/v1/calidad/inspecciones/${row.id}` };
    },
  });
}

export async function regularizarInspeccion(actor: Actor, id: string, input: Record<string, unknown>, key: string | null) {
  requirePermission(actor, 'calidad.regularizar');
  const resultado = outcome(input.resultado);
  const motivo = text(input.motivo);
  const expected = positive(input.versionEsperada);
  const evidenciaId = text(input.evidenciaId);
  if (!motivo || (input.evidenciaId !== undefined && !evidenciaId)) invalid('Indica un motivo y una evidencia válida cuando se incluya.');
  return runIdempotentTransaction({
    actorId: actor.usuarioId, ambito: actor.ambito, method: 'POST', resourceKey: `inspecciones/${id}/regularizaciones`,
    idempotencyKey: key, payloadHash: hashPayload({ resultado, motivo, expected, evidenciaId }),
    authorize: (db) => { findInspection(db, actor, id); },
    execute(db) {
      const { inspection, order } = findInspection(db, actor, id);
      openOrder(order);
      version(inspection.version, expected);
      const ids = new Set(releases(db, id).map((row) => row.id));
      if (resultado !== 'conforme' && (db.recepciones ?? []).some((row) => ids.has(row.liberacionId))) {
        conflict('ESTADO_NO_PERMITE', 'No se puede revertir a bloqueado un lote con recepción registrada.');
      }
      if (evidenciaId) {
        const empresaId = order?.empresaId ?? null;
        assertFileScope(db, evidenciaId, empresaId);
        linkExistingFileToResource(db, actor, {
          archivoId: evidenciaId, tipoRecurso: 'certificado_calidad', recursoId: id,
          empresaId, permisoLectura: 'calidad.certificados.leer',
        });
      }
      const record = {
        id: `reginsp-${randomUUID()}`, inspeccionId: id, resultadoAnterior: inspection.resultadoEfectivo,
        resultado, motivo, evidenciaId: evidenciaId || null, actorId: actor.usuarioId, creadaEn: new Date().toISOString(),
      };
      (db.regularizaciones ??= []).push(record);
      inspection.resultadoEfectivo = resultado;
      inspection.version++;
      const versionOrden = touchOrder(order, actor, record.creadaEn);
      return { status: 201, data: { regularizacionId: record.id, inspeccion: toView(db, actor, inspection), versionOrden } };
    },
  });
}

export async function liberarLote(actor: Actor, id: string, input: Record<string, unknown>, key: string) {
  requirePermission(actor, 'calidad.liberar');
  const cantidad = positive(input.cantidad);
  const expected = positive(input.versionEsperada);
  return runIdempotentTransaction({
    actorId: actor.usuarioId, ambito: actor.ambito, method: 'POST', resourceKey: `inspecciones/${id}/liberaciones`,
    idempotencyKey: key, payloadHash: hashPayload({ cantidad, expected }),
    authorize: (db) => { findInspection(db, actor, id); },
    execute(db) {
      const { inspection, order } = findInspection(db, actor, id);
      openOrder(order);
      version(inspection.version, expected);
      if (!order || !inspection.loteCodigo || inspection.resultadoEfectivo !== 'conforme') {
        conflict('CALIDAD_BLOQUEA_RECEPCION', 'Solo se puede liberar un lote conforme de una orden.');
      }
      if (sum(releases(db, id)) + cantidad > (inspection.cantidadInspeccionada ?? 0)) {
        conflict('SALDO_INSUFICIENTE', 'La liberación excede la cantidad conforme disponible.');
      }
      const liberacion: LiberacionVista = {
        id: `lib-${randomUUID()}`, inspeccionId: id, ordenId: order.id, loteCodigo: inspection.loteCodigo,
        cantidad, actorId: actor.usuarioId, creadaEn: new Date().toISOString(),
      };
      (db.liberaciones ??= []).push(liberacion);
      touchOrder(order, actor, liberacion.creadaEn);
      return { status: 201, data: { liberacion, version: ++inspection.version } };
    },
  });
}

export async function listarRecepciones(actor: Actor, key: string, pagination: PaginationParams) {
  requirePermission(actor, 'produccion.recepciones.leer');
  const db = await readState();
  const order = requireScopedOrder(db, actor, key);
  const rows = (db.recepciones ?? []).filter((row) => row.ordenId === order.id);
  const orderInspections = db.inspecciones.filter((item) => item.ordenId === order.id);
  const orderReleases = (db.liberaciones ?? []).filter((row) => row.ordenId === order.id);
  const userName = (id: string) => db.usuarios.find((u) => u.id === id)?.nombre ?? id;

  const lotesReleased = orderReleases.map((row) => {
    const inspection = db.inspecciones.find((item) => item.id === row.inspeccionId)!;
    const recibidas = sum(rows.filter((item) => item.liberacionId === row.id));
    const bloqueado = inspection.resultadoEfectivo !== 'conforme';
    return {
      liberacionId: row.id,
      inspeccionId: row.inspeccionId,
      loteCodigo: row.loteCodigo,
      resultadoEfectivo: inspection.resultadoEfectivo,
      inspeccionadas: inspection.cantidadInspeccionada ?? 0,
      liberadas: row.cantidad,
      recibidas,
      disponibles: bloqueado ? 0 : row.cantidad - recibidas,
      bloqueado,
      liberadoPorNombre: userName(row.actorId),
      liberadoEn: row.creadaEn.slice(0, 10),
      inspeccionadoPorNombre: userName(inspection.responsableId),
      inspeccionFecha: inspection.fecha,
    };
  });

  const releasedInspIds = new Set(orderReleases.map((row) => row.inspeccionId));
  const blockedInspectionLots = orderInspections
    .filter(
      (insp) =>
        Boolean(insp.loteCodigo) &&
        !releasedInspIds.has(insp.id) &&
        insp.resultadoEfectivo !== 'conforme',
    )
    .map((insp) => ({
      liberacionId: `bloqueado-${insp.id}`,
      inspeccionId: insp.id,
      loteCodigo: insp.loteCodigo!,
      resultadoEfectivo: insp.resultadoEfectivo,
      inspeccionadas: insp.cantidadInspeccionada ?? 0,
      liberadas: 0,
      recibidas: 0,
      disponibles: 0,
      bloqueado: true,
      liberadoPorNombre: 'Bloqueado por Calidad',
      liberadoEn: insp.fecha,
      inspeccionadoPorNombre: userName(insp.responsableId),
      inspeccionFecha: insp.fecha,
    }));

  const lotes = [...lotesReleased, ...blockedInspectionLots];
  const { items, meta } = paginateSlice(rows, pagination);
  const entregaCliente = (db.entregas ?? []).find((e) => e.ordenId === order.id) ?? null;

  return {
    items,
    meta: {
      ...meta,
      lotes,
      versionOrden: order.version,
      entregaCliente,
      resumenOrigen: {
        estadoOrden: order.estado,
        completadas: Math.max(0, order.cantidad - order.saldo),
        cantidad: order.cantidad,
        totalInspecciones: orderInspections.length,
        totalLiberaciones: orderReleases.length,
      },
    },
  };
}

export interface ResumenRecepcionListaOrden {
  lotesLiberados: number;
  unidadesDisponibles: number;
  unidadesRecibidas: number;
  totalInspecciones: number;
  ultimoLiberadorNombre: string | null;
  lotesDetalle: {
    loteCodigo: string;
    resultadoEfectivo: 'conforme' | 'observada' | 'no_conforme';
    liberadas: number;
    recibidas: number;
    disponibles: number;
  }[];
  totalOperaciones: number;
  operacionesCompletadas: number;
  operacionesResumen: {
    secuencia: number;
    procesoNombre: string;
    estado: 'completada' | 'en_curso' | 'pausada' | 'por_iniciar';
  }[];
}

export async function listarResumenRecepcionesPorOrden(
  actor: Actor,
  ordenIds: readonly string[],
): Promise<Record<string, ResumenRecepcionListaOrden>> {
  requirePermission(actor, 'produccion.recepciones.leer');
  const db = await readState();
  const requested = new Set(ordenIds);
  const summary: Record<string, ResumenRecepcionListaOrden> = {};

  for (const order of db.ordenes) {
    if (!requested.has(order.id) || !canAccessEmpresa(actor, order.empresaId)) continue;
    const releasesOrder = (db.liberaciones ?? []).filter((r) => r.ordenId === order.id);
    const receptionsOrder = (db.recepciones ?? []).filter((r) => r.ordenId === order.id);
    const inspectionsOrder = db.inspecciones.filter((i) => i.ordenId === order.id);

    let unidadesDisponibles = 0;
    const lotesDetalle: ResumenRecepcionListaOrden['lotesDetalle'] = [];

    for (const rel of releasesOrder) {
      const insp = db.inspecciones.find((i) => i.id === rel.inspeccionId);
      if (!insp) continue;
      const recibidasRel = sum(receptionsOrder.filter((rec) => rec.liberacionId === rel.id));
      const disponiblesRel =
        insp.resultadoEfectivo === 'conforme' ? Math.max(0, rel.cantidad - recibidasRel) : 0;
      unidadesDisponibles += disponiblesRel;
      lotesDetalle.push({
        loteCodigo: rel.loteCodigo,
        resultadoEfectivo: insp.resultadoEfectivo,
        liberadas: rel.cantidad,
        recibidas: recibidasRel,
        disponibles: disponiblesRel,
      });
    }

    const opsOrder = db.operaciones
      .filter((op) => op.ordenId === order.id)
      .sort((a, b) => a.secuencia - b.secuencia);
    const operacionesResumen = opsOrder.map((op) => {
      const clock = operationClock(db, op.id);
      const completadas = Math.max(0, op.cantidadObjetivo - op.saldo);
      let estado: 'completada' | 'en_curso' | 'pausada' | 'por_iniciar' = 'por_iniciar';
      if (clock.estado === 'finalizada' || (op.saldo === 0 && op.tieneAvances)) {
        estado = 'completada';
      } else if (clock.estado === 'pausada') {
        estado = 'pausada';
      } else if (clock.estado === 'en_curso' || (completadas > 0 && op.saldo > 0)) {
        estado = 'en_curso';
      }
      return {
        secuencia: op.secuencia,
        procesoNombre: db.procesos.find((p) => p.id === op.procesoId)?.nombre ?? op.procesoId,
        estado,
      };
    });

    const lastRelease = releasesOrder[releasesOrder.length - 1];
    const ultimoLiberadorNombre = lastRelease
      ? db.usuarios.find((u) => u.id === lastRelease.actorId)?.nombre ?? lastRelease.actorId
      : null;

    summary[order.id] = {
      lotesLiberados: releasesOrder.length,
      unidadesDisponibles,
      unidadesRecibidas: sum(receptionsOrder),
      totalInspecciones: inspectionsOrder.length,
      ultimoLiberadorNombre,
      lotesDetalle,
      totalOperaciones: operacionesResumen.length,
      operacionesCompletadas: operacionesResumen.filter((o) => o.estado === 'completada').length,
      operacionesResumen,
    };
  }

  return summary;
}

export async function registrarRecepcion(actor: Actor, orderKey: string, input: Record<string, unknown>, key: string) {
  requirePermission(actor, 'produccion.recepciones.crear');
  const liberacionId = text(input.liberacionId);
  const referencia = text(input.referencia).toUpperCase();
  const cantidad = positive(input.cantidad);
  const expected = positive(input.versionEsperada);
  if (!liberacionId || !referencia) invalid('La liberación y la referencia son requeridas.');
  const orderId = requireScopedOrder(await readState(), actor, orderKey).id;
  return runIdempotentTransaction({
    actorId: actor.usuarioId, ambito: actor.ambito, method: 'POST', resourceKey: `ordenes/${orderId}/recepciones`,
    idempotencyKey: key, payloadHash: hashPayload({ liberacionId, referencia, cantidad, expected }),
    authorize: (db) => { requireScopedOrder(db, actor, orderId); },
    execute(db) {
      const order = requireScopedOrder(db, actor, orderId);
      openOrder(order);
      const release = db.liberaciones?.find((row) => row.id === liberacionId && row.ordenId === order.id);
      if (!release) missing();
      const { inspection } = findInspection(db, actor, release.inspeccionId);
      if (inspection.resultadoEfectivo !== 'conforme') conflict('CALIDAD_BLOQUEA_RECEPCION', 'El lote está bloqueado.');
      const rows = db.recepciones ??= [];
      if (rows.some((row) => row.ordenId === order.id && row.loteCodigo === release.loteCodigo && row.referencia === referencia)) {
        conflict('RECEPCION_DUPLICADA', 'La referencia ya fue registrada para el lote.');
      }
      if (sum(rows.filter((row) => row.liberacionId === release.id)) + cantidad > release.cantidad) {
        conflict('SALDO_INSUFICIENTE', 'La recepción excede la cantidad liberada disponible.');
      }
      version(order.version, expected);
      const recepcion: RecepcionVista = {
        id: `recep-${randomUUID()}`, ordenId: order.id, liberacionId, loteCodigo: release.loteCodigo,
        cantidad, referencia, actorId: actor.usuarioId, recibidaEn: new Date().toISOString(),
      };
      rows.push(recepcion);
      return { status: 201, data: { recepcion, version: touchOrder(order, actor, recepcion.recibidaEn)! } };
    },
  });
}

export interface ResumenCalidadOrden {
  totalLotes: number;
  inspeccionadas: number;
  liberadas: number;
  pendientesLiberar: number;
  bloqueadas: number;
}

export async function resumenCalidadPorOrden(
  actor: Actor,
  ordenIds: readonly string[],
): Promise<Record<string, ResumenCalidadOrden>> {
  requirePermission(actor, 'calidad.inspecciones.leer');
  const db = await readState();
  const requested = new Set(ordenIds);
  const summary: Record<string, ResumenCalidadOrden> = {};

  for (const order of db.ordenes) {
    if (!requested.has(order.id) || !canAccessEmpresa(actor, order.empresaId)) continue;
    const orderInspections = db.inspecciones.filter((insp) => insp.ordenId === order.id);
    const orderReleases = db.liberaciones ?? [];

    let inspeccionadas = 0;
    let liberadas = 0;
    let pendientesLiberar = 0;
    let bloqueadas = 0;

    for (const insp of orderInspections) {
      const qty = insp.cantidadInspeccionada ?? 0;
      inspeccionadas += qty;
      const libInsp = sum(orderReleases.filter((rel) => rel.inspeccionId === insp.id));
      if (insp.resultadoEfectivo === 'conforme') {
        liberadas += libInsp;
        if (insp.loteCodigo) {
          pendientesLiberar += Math.max(0, qty - libInsp);
        }
      } else {
        bloqueadas += qty;
      }
    }

    summary[order.id] = {
      totalLotes: orderInspections.filter((insp) => Boolean(insp.loteCodigo)).length,
      inspeccionadas,
      liberadas,
      pendientesLiberar,
      bloqueadas,
    };
  }

  return summary;
}

function validIsoDate(value: unknown, fallback: string): string {
  const raw = typeof value === 'string' && value.trim() ? value.trim() : fallback;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    invalid('La fecha de entrega debe tener formato YYYY-MM-DD.');
  }
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) {
    invalid('Fecha de entrega inválida.');
  }
  return raw;
}

export async function registrarEntregaCliente(
  actor: Actor,
  orderKey: string,
  input: Record<string, unknown>,
  key: string | null,
): Promise<{ status: number; data: { entrega: EntregaClienteVista; orden: ReturnType<typeof toOrdenListadoItem> } }> {
  requirePermission(actor, 'ordenes.entregar');
  const todayIso = new Date().toISOString().slice(0, 10);
  const fechaEntrega = validIsoDate(input.fechaEntrega, todayIso);
  const referencia = text(input.referencia).toUpperCase();
  const rawIdent =
    input.identificacion && typeof input.identificacion === 'object' && !Array.isArray(input.identificacion)
      ? (input.identificacion as Record<string, unknown>)
      : {};
  const identTipo =
    rawIdent.tipo === 'pieza' || rawIdent.tipo === 'lote' || rawIdent.tipo === 'item'
      ? rawIdent.tipo
      : 'lote';
  const identCodigo = text(rawIdent.codigo);
  if (!referencia || !identCodigo) {
    invalid('Indica la referencia de entrega/guía y el código de lote o pieza entregado.');
  }

  const orderId = requireScopedOrder(await readState(), actor, orderKey).id;

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: `/api/v1/ordenes/${orderId}/entregas`,
    idempotencyKey: key,
    payloadHash: hashPayload({ fechaEntrega, referencia, tipo: identTipo, codigo: identCodigo }),
    authorize: (db) => {
      requireScopedOrder(db, actor, orderId);
    },
    execute: (db) => {
      const order = requireScopedOrder(db, actor, orderId);
      if (order.estado === 'entregada' || (db.entregas ?? []).some((e) => e.ordenId === order.id)) {
        conflict('ESTADO_NO_PERMITE', 'La orden ya tiene entrega confirmada al cliente.');
      }

      const orderInspections = db.inspecciones.filter((i) => i.ordenId === order.id);
      const conformeIds = new Set(
        orderInspections.filter((i) => i.resultadoEfectivo === 'conforme').map((i) => i.id),
      );
      const validReleaseIds = new Set(
        (db.liberaciones ?? [])
          .filter((lib) => lib.ordenId === order.id && conformeIds.has(lib.inspeccionId))
          .map((lib) => lib.id),
      );
      const recibidasAptas = (db.recepciones ?? [])
        .filter((rec) => rec.ordenId === order.id && validReleaseIds.has(rec.liberacionId))
        .reduce((acc, rec) => acc + rec.cantidad, 0);

      if (recibidasAptas < order.cantidad) {
        if (orderInspections.some((i) => i.resultadoEfectivo !== 'conforme')) {
          conflict(
            'CALIDAD_BLOQUEA_ENTREGA',
            'Existe una observación o no conformidad abierta que bloquea la entrega al cliente.',
          );
        }
        conflict(
          'SALDO_INSUFICIENTE',
          `Completa primero la recepción interna de todas las unidades (${recibidasAptas}/${order.cantidad} uds.) antes de confirmar la entrega al cliente.`,
        );
      }

      const now = new Date().toISOString();
      const entrega: EntregaRecord = {
        id: `ent-${randomUUID()}`,
        pedidoId: order.pedidoId,
        ordenId: order.id,
        empresaId: order.empresaId,
        componenteId: order.componenteId,
        fechaEntrega,
        referencia,
        identificacion: {
          tipo: identTipo,
          codigo: identCodigo,
        },
      };

      (db.entregas ??= []).push(entrega);
      order.estado = 'entregada';
      touchOrder(order, actor, now);

      return {
        status: 201,
        data: {
          entrega,
          orden: toOrdenListadoItem(db, order),
        },
      };
    },
  });
}
