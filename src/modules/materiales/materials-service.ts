import { randomUUID } from 'node:crypto';
import { requireScopedOrder } from '@/modules/produccion/orders-service';
import type { Actor } from '@/server/auth/actor';
import { requirePermission } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type { OrdenRecord, SycloxDatabase } from '@/server/db/types';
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

function quantity(value: unknown, allowZero: boolean) {
  if (typeof value !== 'string' || !/^\d{1,15}(\.\d{1,3})?$/.test(value.trim())) invalid('Cantidad decimal inválida.');
  const amount = units(value.trim());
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
