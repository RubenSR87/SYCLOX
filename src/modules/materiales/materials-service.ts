import { randomUUID } from 'node:crypto';
import { operationClock } from '@/modules/produccion/operation-events-service';
import { requireScopedOrder } from '@/modules/produccion/orders-service';
import type { Actor } from '@/server/auth/actor';
import { canAccessEmpresa, hasPermission, requirePermission } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type {
  OperacionRecord,
  OrdenRecord,
  ReporteMaterialPlantaRecord,
  SycloxDatabase,
} from '@/server/db/types';
import { hashPayload, runIdempotentTransaction } from '@/server/http/idempotency';
import { DomainError } from '@/server/http/problem';
import { paginateSlice, type PaginationParams } from '@/server/http/response';
import type { AjusteConsumoVista, ConsumoVista, TotalConsumoVista } from './materials-port';

const scale = BigInt(1000);

function invalid(detail: string): never {
  throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail });
}

function format(amount: bigint) {
  return `${amount / scale}.${String(amount % scale).padStart(3, '0')}`;
}

function units(value: string) {
  const [integer, fraction = ''] = value.split('.');
  return BigInt(integer + fraction.padEnd(3, '0'));
}

function normalizeDecimalString(value: unknown): string | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.includes('.') && trimmed.split(',').length === 2) {
    return trimmed.replace(',', '.');
  }
  return trimmed;
}

function quantity(value: unknown, allowZero: boolean) {
  const normalized = normalizeDecimalString(value);
  if (normalized === null || !/^\d{1,15}(\.\d{1,3})?$/.test(normalized)) {
    invalid('Cantidad decimal inválida.');
  }
  const amount = units(normalized);
  if (!allowZero && amount === BigInt(0)) invalid('La cantidad debe ser positiva.');
  return format(amount);
}

function isClosed(db: SycloxDatabase, order: OrdenRecord) {
  return order.estado === 'entregada' || (db.recepciones ?? [])
    .filter((row) => row.ordenId === order.id)
    .reduce((total, row) => total + row.cantidad, 0) >= order.cantidad;
}

function checkOpen(db: SycloxDatabase, order: OrdenRecord) {
  if (isClosed(db, order)) {
    throw new DomainError({ status: 409, code: 'ESTADO_NO_PERMITE', detail: 'La orden cerrada no admite consumos ni ajustes.' });
  }
}

export function consumosVisiblesOrden(db: SycloxDatabase, actor: Actor, key: string) {
  requirePermission(actor, 'materiales.consumos.leer');
  const order = requireScopedOrder(db, actor, key);
  const rows = (db.consumos ?? []).filter((row) => row.ordenId === order.id)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  return { order, rows };
}

export async function listarConsumos(actor: Actor, key: string, pagination: PaginationParams) {
  const db = await readState();
  const { rows, order } = consumosVisiblesOrden(db, actor, key);
  const groups = new Map<string, { row: ConsumoVista; sum: bigint }>();
  for (const row of rows) {
    const groupKey = `${row.materialId}:${row.unidad}`;
    const group = groups.get(groupKey) ?? { row, sum: BigInt(0) };
    group.sum += units(row.cantidadEfectiva);
    groups.set(groupKey, group);
  }
  const totales: TotalConsumoVista[] = [...groups.values()].map(({ row, sum }) => ({
    materialId: row.materialId, materialNombre: row.materialNombre, unidad: row.unidad,
    registrado: format(sum), previsto: null,
  }));
  const { items, meta } = paginateSlice(rows, pagination);
  return { items, meta: { ...meta, totales, ordenCerrada: isClosed(db, order) } };
}

export function parseConsumoInput(input: Record<string, unknown>): Pick<ConsumoVista, 'materialId' | 'unidad' | 'fecha' | 'cantidad'> {
  const { materialId, unidad, fecha } = input;
  if (typeof materialId !== 'string' || (unidad !== 'kg' && unidad !== 'm' && unidad !== 'unidad')) {
    invalid('Material o unidad inválidos.');
  }
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) invalid('Fecha inválida.');
  const instant = new Date(`${fecha}T00:00:00Z`);
  if (!Number.isFinite(instant.getTime()) || instant.toISOString().slice(0, 10) !== fecha) invalid('Fecha inválida.');
  const cantidad = quantity(input.cantidad, false);
  return { materialId, unidad, fecha, cantidad };
}

export function prepareConsumo(db: SycloxDatabase, actor: Actor, orderKey: string, input: ReturnType<typeof parseConsumoInput>) {
  const order = requireScopedOrder(db, actor, orderKey);
  checkOpen(db, order);
  const material = db.materiales.find((row) => row.id === input.materialId);
  if (!material) invalid('Material no disponible.');
  return { order, input, materialNombre: material.nombre };
}

export function insertConsumo(db: SycloxDatabase, actor: Actor, prepared: ReturnType<typeof prepareConsumo>) {
  const { order, input, materialNombre } = prepared;
  const consumo: ConsumoVista = {
    id: `consumo-${randomUUID()}`, ordenId: order.id, ...input, materialNombre,
    cantidadEfectiva: input.cantidad, responsableId: actor.usuarioId, version: 1,
  };
  (db.consumos ??= []).push(consumo);
  return consumo;
}

export async function registrarConsumo(actor: Actor, orderKey: string, input: Record<string, unknown>, key: string) {
  requirePermission(actor, 'materiales.consumos.crear');
  const parsed = parseConsumoInput(input);
  const order = requireScopedOrder(await readState(), actor, orderKey);
  return runIdempotentTransaction({
    actorId: actor.usuarioId, ambito: actor.ambito, method: 'POST', resourceKey: `ordenes/${order.id}/consumos`,
    idempotencyKey: key, payloadHash: hashPayload(parsed),
    authorize: (db) => { requireScopedOrder(db, actor, order.id); },
    execute(db) {
      const consumo = insertConsumo(db, actor, prepareConsumo(db, actor, order.id, parsed));
      return { status: 201, data: consumo };
    },
  });
}

function requireConsumo(db: SycloxDatabase, actor: Actor, id: string) {
  const consumo = db.consumos?.find((row) => row.id === id);
  if (!consumo) throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'Consumo no disponible.' });
  return { consumo, order: requireScopedOrder(db, actor, consumo.ordenId) };
}

export async function ajustarConsumo(actor: Actor, id: string, input: Record<string, unknown>, key: string) {
  requirePermission(actor, 'materiales.consumos.ajustar');
  const cantidad = quantity(input.cantidad, true);
  const motivo = typeof input.motivo === 'string' ? input.motivo.trim() : '';
  const { versionEsperada } = input;
  if (!motivo || typeof versionEsperada !== 'number' || !Number.isSafeInteger(versionEsperada) || versionEsperada < 1) {
    invalid('El ajuste requiere motivo y versión válida.');
  }
  return runIdempotentTransaction({
    actorId: actor.usuarioId, ambito: actor.ambito, method: 'POST', resourceKey: `consumos/${id}/ajustes`,
    idempotencyKey: key, payloadHash: hashPayload({ cantidad, motivo, versionEsperada }),
    authorize: (db) => { requireConsumo(db, actor, id); },
    execute(db) {
      const { consumo, order } = requireConsumo(db, actor, id);
      checkOpen(db, order);
      if (consumo.version !== versionEsperada) {
        throw new DomainError({ status: 409, code: 'VERSION_DESACTUALIZADA', detail: 'El consumo fue modificado.' });
      }
      const ajuste: AjusteConsumoVista = {
        id: `ajcons-${randomUUID()}`, consumoId: id, cantidadAnterior: consumo.cantidadEfectiva,
        cantidadAplicada: cantidad, motivo, autorId: actor.usuarioId, creadoEn: new Date().toISOString(),
      };
      (db.ajustesConsumo ??= []).push(ajuste);
      consumo.cantidadEfectiva = cantidad;
      consumo.version++;
      return { status: 201, data: { ajuste, consumo } };
    },
  });
}

// ---------- INTERCONEXIÓN PLANTA -> MATERIALES (OPCIÓN 2) ----------

export type EstadoOperacionMaterial = 'completada' | 'en_curso' | 'pausada' | 'por_iniciar';

export interface ContextoOperacionMaterial {
  id: string;
  secuencia: number;
  procesoNombre: string;
  maquinaNombre: string;
  operarioNombre: string;
  completadas: number;
  cantidadObjetivo: number;
  saldo: number;
  estadoEjecucion: EstadoOperacionMaterial;
  notasAvance: string[];
}

export interface ContextoMaterialesOrden {
  materialBaseId: string | null;
  materialBaseNombre: string | null;
  operaciones: ContextoOperacionMaterial[];
  reportesPlanta: ReporteMaterialPlantaRecord[];
}

export interface ResumenMaterialesListaOrden {
  materialBaseId: string | null;
  materialBaseNombre: string | null;
  ordenCerrada: boolean;
  reportesPendientes: number;
  totalesConsumo: TotalConsumoVista[];
  totalOperaciones: number;
  operacionesCompletadas: number;
  operacionesResumen: {
    secuencia: number;
    procesoNombre: string;
    estado: EstadoOperacionMaterial;
  }[];
}

function resolveOperationExecutionState(
  db: SycloxDatabase,
  op: OperacionRecord,
): EstadoOperacionMaterial {
  const clock = operationClock(db, op.id);
  const completadas = Math.max(0, op.cantidadObjetivo - op.saldo);
  if (clock.estado === 'finalizada' || (op.saldo === 0 && op.tieneAvances)) {
    return 'completada';
  }
  if (clock.estado === 'pausada') return 'pausada';
  if (clock.estado === 'en_curso' || (completadas > 0 && op.saldo > 0)) {
    return 'en_curso';
  }
  return 'por_iniciar';
}

function summarizeTotalesConsumo(rows: readonly ConsumoVista[]): TotalConsumoVista[] {
  const groups = new Map<string, { row: ConsumoVista; sum: bigint }>();
  for (const row of rows) {
    const groupKey = `${row.materialId}:${row.unidad}`;
    const group = groups.get(groupKey) ?? { row, sum: BigInt(0) };
    group.sum += units(row.cantidadEfectiva);
    groups.set(groupKey, group);
  }
  return [...groups.values()].map(({ row, sum }) => ({
    materialId: row.materialId,
    materialNombre: row.materialNombre,
    unidad: row.unidad,
    registrado: format(sum),
    previsto: null,
  }));
}

export async function listarContextoMaterialesOrden(
  actor: Actor,
  orderKey: string,
): Promise<ContextoMaterialesOrden> {
  requirePermission(actor, 'materiales.consumos.leer');
  const db = await readState();
  const order = requireScopedOrder(db, actor, orderKey);
  const comp = db.componentes.find((c) => c.id === order.componenteId);
  const mat = comp ? db.materiales.find((m) => m.id === comp.materialId) : undefined;

  const operaciones = db.operaciones
    .filter((op) => op.ordenId === order.id)
    .sort((a, b) => a.secuencia - b.secuencia)
    .map<ContextoOperacionMaterial>((op) => ({
      id: op.id,
      secuencia: op.secuencia,
      procesoNombre: db.procesos.find((p) => p.id === op.procesoId)?.nombre ?? op.procesoId,
      maquinaNombre: db.maquinas.find((m) => m.id === op.maquinaId)?.nombre ?? op.maquinaId,
      operarioNombre: db.usuarios.find((u) => u.id === op.operarioId)?.nombre ?? op.operarioId,
      completadas: Math.max(0, op.cantidadObjetivo - op.saldo),
      cantidadObjetivo: op.cantidadObjetivo,
      saldo: op.saldo,
      estadoEjecucion: resolveOperationExecutionState(db, op),
      notasAvance: db.avances
        .filter((a) => a.operacionId === op.id && Boolean(a.nota))
        .map((a) => a.nota!)
        .slice(-3),
    }));

  const reportesPlanta = [...(db.reportesMaterialPlanta ?? [])]
    .filter((r) => r.ordenId === order.id)
    .sort((a, b) => b.reportadoEn.localeCompare(a.reportadoEn));

  return {
    materialBaseId: comp?.materialId ?? null,
    materialBaseNombre: mat?.nombre ?? comp?.materialId ?? null,
    operaciones,
    reportesPlanta,
  };
}

export async function listarResumenMaterialesPorOrden(
  actor: Actor,
  ordenIds: readonly string[],
): Promise<Record<string, ResumenMaterialesListaOrden>> {
  requirePermission(actor, 'materiales.consumos.leer');
  const db = await readState();
  const requested = new Set(ordenIds);
  const result: Record<string, ResumenMaterialesListaOrden> = {};

  for (const order of db.ordenes) {
    if (!requested.has(order.id) || !canAccessEmpresa(actor, order.empresaId)) continue;
    const comp = db.componentes.find((c) => c.id === order.componenteId);
    const mat = comp ? db.materiales.find((m) => m.id === comp.materialId) : undefined;
    const opsOrder = db.operaciones
      .filter((op) => op.ordenId === order.id)
      .sort((a, b) => a.secuencia - b.secuencia);
    const operacionesResumen = opsOrder.map((op) => ({
      secuencia: op.secuencia,
      procesoNombre: db.procesos.find((p) => p.id === op.procesoId)?.nombre ?? op.procesoId,
      estado: resolveOperationExecutionState(db, op),
    }));
    const consumosOrder = (db.consumos ?? []).filter((c) => c.ordenId === order.id);
    const reportesPendientes = (db.reportesMaterialPlanta ?? []).filter(
      (r) => r.ordenId === order.id && r.estado === 'pendiente',
    ).length;

    result[order.id] = {
      materialBaseId: comp?.materialId ?? null,
      materialBaseNombre: mat?.nombre ?? comp?.materialId ?? null,
      ordenCerrada: isClosed(db, order),
      reportesPendientes,
      totalesConsumo: summarizeTotalesConsumo(consumosOrder),
      totalOperaciones: operacionesResumen.length,
      operacionesCompletadas: operacionesResumen.filter((o) => o.estado === 'completada').length,
      operacionesResumen,
    };
  }

  return result;
}

export async function reportarMaterialDesdePlanta(
  actor: Actor,
  operacionId: string,
  input: Record<string, unknown>,
  key: string,
) {
  requirePermission(actor, 'produccion.avances.crear');
  const fecha =
    typeof input.fecha === 'string' && input.fecha.trim()
      ? input.fecha.trim()
      : new Date().toISOString().slice(0, 10);
  const parsed = parseConsumoInput({
    materialId: input.materialId,
    unidad: input.unidad,
    cantidad: input.cantidad,
    fecha,
  });
  const nota = typeof input.nota === 'string' ? input.nota.trim().slice(0, 200) || null : null;

  const ensureOpAllowed = (db: SycloxDatabase) => {
    const op = (db.operaciones ?? []).find((row) => row.id === operacionId);
    if (!op) {
      throw new DomainError({
        status: 404,
        code: 'RECURSO_NO_DISPONIBLE',
        detail: 'La operación indicada no existe.',
      });
    }
    const order = requireScopedOrder(db, actor, op.ordenId);
    const canAct =
      op.operarioId === actor.usuarioId ||
      hasPermission(actor, 'produccion.supervision.leer') ||
      hasPermission(actor, 'produccion.avances.ajustar');
    if (!canAct) {
      throw new DomainError({
        status: 403,
        code: 'ACCESO_DENEGADO',
        detail: 'Solo el operario asignado puede reportar consumo en esta operación.',
      });
    }
    return { op, order };
  };

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: `/api/v1/operaciones/${operacionId}/materiales-reportados`,
    idempotencyKey: key,
    payloadHash: hashPayload({ ...parsed, nota }),
    authorize: (db) => {
      ensureOpAllowed(db);
    },
    execute: (db) => {
      const { op, order } = ensureOpAllowed(db);
      checkOpen(db, order);
      const material = (db.materiales ?? []).find((m) => m.id === parsed.materialId);
      if (!material) invalid('Material no disponible.');

      const procesoNombre =
        (db.procesos ?? []).find((p) => p.id === op.procesoId)?.nombre ?? op.procesoId;
      const record: ReporteMaterialPlantaRecord = {
        id: `rmat-${randomUUID().slice(0, 8)}`,
        ordenId: order.id,
        operacionId: op.id,
        secuencia: op.secuencia,
        procesoNombre,
        materialId: parsed.materialId,
        materialNombre: material.nombre,
        unidad: parsed.unidad,
        cantidad: parsed.cantidad,
        fecha: parsed.fecha,
        nota,
        estado: 'pendiente',
        reportadoPorId: actor.usuarioId,
        reportadoPorNombre: actor.nombre,
        reportadoEn: new Date().toISOString(),
        consumoId: null,
        resueltoPorId: null,
        resueltoPorNombre: null,
        resueltoEn: null,
        motivoResolucion: null,
      };
      (db.reportesMaterialPlanta ??= []).push(record);
      return { status: 201, data: record };
    },
  });
}

export async function resolverReporteMaterialPlanta(
  actor: Actor,
  reporteId: string,
  input: Record<string, unknown>,
  key: string,
) {
  requirePermission(actor, 'materiales.consumos.crear');
  const accion = input.accion === 'confirmar' || input.accion === 'descartar' ? input.accion : null;
  if (!accion) invalid('Indica una acción válida: confirmar o descartar.');
  const motivo = typeof input.motivo === 'string' ? input.motivo.trim().slice(0, 200) : '';
  if (accion === 'descartar' && !motivo) {
    invalid('Indica el motivo para descartar el reporte de Planta.');
  }

  return runIdempotentTransaction<{
    reporte: ReporteMaterialPlantaRecord;
    consumo: ConsumoVista | null;
  }>({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: `/api/v1/materiales/reportes/${reporteId}/resolver`,
    idempotencyKey: key,
    payloadHash: hashPayload({ accion, input }),
    authorize: (db) => {
      const rep = (db.reportesMaterialPlanta ?? []).find((r) => r.id === reporteId);
      if (!rep) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'El reporte de material indicado no existe.',
        });
      }
      requireScopedOrder(db, actor, rep.ordenId);
    },
    execute: (db) => {
      const rep = (db.reportesMaterialPlanta ?? []).find((r) => r.id === reporteId);
      if (!rep) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'El reporte de material indicado no existe.',
        });
      }
      const order = requireScopedOrder(db, actor, rep.ordenId);
      if (rep.estado !== 'pendiente') {
        throw new DomainError({
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: 'Este reporte de Planta ya fue resuelto previamente.',
        });
      }

      const now = new Date().toISOString();
      if (accion === 'descartar') {
        rep.estado = 'descartado';
        rep.resueltoPorId = actor.usuarioId;
        rep.resueltoPorNombre = actor.nombre;
        rep.resueltoEn = now;
        rep.motivoResolucion = motivo;
        return { status: 200, data: { reporte: rep, consumo: null } };
      }

      const parsed = parseConsumoInput({
        materialId: input.materialId ?? rep.materialId,
        unidad: input.unidad ?? rep.unidad,
        cantidad: input.cantidad ?? rep.cantidad,
        fecha: input.fecha ?? rep.fecha,
      });
      const prepared = prepareConsumo(db, actor, order.id, parsed);
      const consumo = insertConsumo(db, actor, prepared);
      rep.estado = 'confirmado';
      rep.consumoId = consumo.id;
      rep.resueltoPorId = actor.usuarioId;
      rep.resueltoPorNombre = actor.nombre;
      rep.resueltoEn = now;
      rep.motivoResolucion = motivo || `Confirmado desde reporte Sec. ${rep.secuencia}`;
      return { status: 201, data: { reporte: rep, consumo } };
    },
  });
}
