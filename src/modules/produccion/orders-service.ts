import { randomUUID } from 'node:crypto';
import type { Actor } from '@/server/auth/actor';
import {
  assertEmpresaScope,
  canAccessEmpresa,
  requirePermission,
  resolveEmpresaFilter,
} from '@/server/auth/guards';
import { readState, withTransaction } from '@/server/db/storage';
import type { EstadoOrden, OrdenRecord, PrioridadOrden, SycloxDatabase } from '@/server/db/types';
import type { PermisoCodigo } from '@/server/db/types';
import { DomainError } from '@/server/http/problem';
import { hashPayload, runIdempotentTransaction } from '@/server/http/idempotency';
import { paginateSlice, type PaginationMeta, type PaginationParams } from '@/server/http/response';
import type { Tone } from '@/ui/primitives';

export interface OrdenListadoItem {
  id: string;
  numeroOrden: string;
  pedidoId: string;
  pedidoItemId: string;
  referenciaPedido: string;
  empresaId: string;
  empresaNombre: string;
  componenteId: string;
  numeroParte: string;
  componenteNombre: string;
  foto: string;
  cantidad: number;
  saldo: number;
  completadas: number;
  fechaRequerida: string;
  prioridad: PrioridadOrden;
  estado: EstadoOrden;
  liberadas?: number;
  recibidas?: number;
  version: number;
}

const VALID_ESTADOS: readonly EstadoOrden[] = [
  'pendiente',
  'programada',
  'en_produccion',
  'pendiente_calidad',
  'entregada',
];

const VALID_PRIORIDADES: readonly PrioridadOrden[] = ['normal', 'alta'];

export function estadoOrdenLabel(estado: EstadoOrden): { label: string; tone: Tone } {
  switch (estado) {
    case 'pendiente':
      return { label: 'Pendiente', tone: 'neutral' };
    case 'programada':
      return { label: 'Programada', tone: 'accent' };
    case 'en_produccion':
      return { label: 'En producción', tone: 'accent' };
    case 'pendiente_calidad':
      return { label: 'Pendiente calidad', tone: 'warning' };
    case 'entregada':
      return { label: 'Entregada', tone: 'good' };
  }
}

export function estadoOrdenOperativoLabel(
  order: Pick<OrdenListadoItem, 'estado' | 'cantidad' | 'liberadas' | 'recibidas'>,
): { label: string; tone: Tone } {
  if (order.estado === 'entregada') {
    return { label: 'Entregada', tone: 'good' };
  }
  if (order.estado === 'pendiente_calidad') {
    if ((order.recibidas ?? 0) >= order.cantidad && order.cantidad > 0) {
      return { label: 'Recibida · Lista para entrega', tone: 'good' };
    }
    if ((order.recibidas ?? 0) > 0) {
      return { label: `Recepción parcial (${order.recibidas}/${order.cantidad})`, tone: 'accent' };
    }
    if ((order.liberadas ?? 0) >= order.cantidad && order.cantidad > 0) {
      return { label: 'Calidad liberada · En recepción', tone: 'accent' };
    }
    if ((order.liberadas ?? 0) > 0) {
      return { label: `Calidad parcial (${order.liberadas}/${order.cantidad})`, tone: 'accent' };
    }
  }
  return estadoOrdenLabel(order.estado);
}

export function formatIsoDateShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function findOrdenByIdOrNumero(db: SycloxDatabase, key: string): OrdenRecord | null {
  return (
    db.ordenes.find((o) => o.id === key) ??
    db.ordenes.find((o) => o.numeroOrden.toUpperCase() === key.trim().toUpperCase()) ??
    null
  );
}

export function toOrdenListadoItem(db: SycloxDatabase, orden: OrdenRecord): OrdenListadoItem {
  const empresa = db.empresas.find((e) => e.id === orden.empresaId);
  const comp = db.componentes.find((c) => c.id === orden.componenteId);
  const pedido = db.pedidosAceptados.find((p) => p.id === orden.pedidoId);

  const conformeInspIds = new Set(
    db.inspecciones
      .filter((i) => i.ordenId === orden.id && i.resultadoEfectivo === 'conforme')
      .map((i) => i.id),
  );
  const liberadas = (db.liberaciones ?? [])
    .filter((lib) => lib.ordenId === orden.id && conformeInspIds.has(lib.inspeccionId))
    .reduce((acc, lib) => acc + lib.cantidad, 0);
  const recibidas = (db.recepciones ?? [])
    .filter((rec) => rec.ordenId === orden.id)
    .reduce((acc, rec) => acc + rec.cantidad, 0);

  return {
    id: orden.id,
    numeroOrden: orden.numeroOrden,
    pedidoId: orden.pedidoId,
    pedidoItemId: orden.pedidoItemId,
    referenciaPedido: pedido?.referencia ?? orden.pedidoId,
    empresaId: orden.empresaId,
    empresaNombre: empresa?.nombre ?? orden.empresaId,
    componenteId: orden.componenteId,
    numeroParte: comp?.numeroParte ?? orden.componenteId,
    componenteNombre: comp?.nombre ?? orden.componenteId,
    foto: comp?.foto ?? 'pieza-cotizacion',
    cantidad: orden.cantidad,
    saldo: orden.saldo,
    completadas: Math.max(0, orden.cantidad - orden.saldo),
    fechaRequerida: orden.fechaRequerida,
    prioridad: orden.prioridad,
    estado: orden.estado,
    liberadas,
    recibidas,
    version: orden.version,
  };
}

function assertValidIsoDateOrEmpty(value: string | undefined, campo: string): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: `El parámetro ${campo} debe tener formato YYYY-MM-DD.`,
      errors: [{ campo, mensaje: 'Formato YYYY-MM-DD requerido.' }],
    });
  }
  return trimmed;
}

export async function listarOrdenes(
  actor: Actor,
  filters: {
    estado?: string;
    desde?: string;
    hasta?: string;
    prioridad?: string;
  },
  pagination: PaginationParams,
  area: PermisoOrdenArea = 'ordenes.leer',
): Promise<{ items: OrdenListadoItem[]; meta: PaginationMeta }> {
  requirePermission(actor, area);

  const estado = filters.estado?.trim() || undefined;
  if (estado && !VALID_ESTADOS.includes(estado as EstadoOrden)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'El estado de orden indicado no es válido.',
      errors: [{ campo: 'estado', mensaje: 'Estado no admitido.' }],
    });
  }

  const prioridad = filters.prioridad?.trim() || undefined;
  if (prioridad && !VALID_PRIORIDADES.includes(prioridad as PrioridadOrden)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'La prioridad indicada no es válida.',
      errors: [{ campo: 'prioridad', mensaje: 'Prioridad no admitida.' }],
    });
  }

  const desde = assertValidIsoDateOrEmpty(filters.desde, 'desde');
  const hasta = assertValidIsoDateOrEmpty(filters.hasta, 'hasta');

  if (desde && hasta && desde > hasta) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'La fecha desde no puede ser posterior a la fecha hasta.',
      errors: [{ campo: 'desde', mensaje: 'Rango de fechas inválido.' }],
    });
  }

  const db = await readState();
  const visibles = db.ordenes
    .filter((orden) => {
      if (!canAccessEmpresa(actor, orden.empresaId)) return false;
      if (estado && orden.estado !== estado) return false;
      if (prioridad && orden.prioridad !== prioridad) return false;
      if (desde && orden.fechaRequerida < desde) return false;
      if (hasta && orden.fechaRequerida > hasta) return false;
      return true;
    })
    .sort((a, b) => {
      const dateCmp = a.fechaRequerida.localeCompare(b.fechaRequerida);
      if (dateCmp !== 0) return dateCmp;
      if (a.prioridad !== b.prioridad) {
        return a.prioridad === 'alta' ? -1 : 1;
      }
      return a.id.localeCompare(b.id);
    })
    .map((orden) => toOrdenListadoItem(db, orden));

  return paginateSlice(visibles, pagination);
}

type PermisoOrdenArea = Extract<PermisoCodigo, 'ordenes.leer' | 'ordenes.editar' | 'produccion.instrucciones.leer' | 'calidad.inspecciones.leer' |
  'calidad.inspecciones.crear' | 'materiales.consumos.leer' | 'produccion.recepciones.leer'>;

export async function obtenerOrdenAutorizada(actor: Actor, ordenIdOrNumero: string, area: PermisoOrdenArea = 'ordenes.leer'): Promise<OrdenListadoItem> {
  requirePermission(actor, area);
  const db = await readState();
  return toOrdenListadoItem(db, requireScopedOrder(db, actor, ordenIdOrNumero));
}

export function requireScopedOrder(db: SycloxDatabase, actor: Actor, key: string): OrdenRecord {
  const orden = findOrdenByIdOrNumero(db, key);
  if (!orden) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La orden de fabricación solicitada no existe.',
    });
  }
  assertEmpresaScope(actor, orden.empresaId);
  return orden;
}

export interface PedidoAceptadoResumen {
  id: string;
  empresaId: string;
  empresaNombre: string;
  referencia: string;
  fechaAceptacion: string;
  fechaAprobada: string | null;
  items: {
    id: string;
    componenteId: string;
    numeroParte: string;
    componenteNombre: string;
    cantidad: number;
    saldoParaOrden: number;
  }[];
}

export async function listarPedidosAceptadosDisponibles(
  actor: Actor,
  filters: { empresaId?: string; q?: string } = {},
): Promise<PedidoAceptadoResumen[]> {
  requirePermission(actor, 'ordenes.crear');
  const empresas = resolveEmpresaFilter(actor, filters.empresaId);
  const term = filters.q?.trim().toLowerCase() ?? '';
  const db = await readState();
  const empresasActivas = new Set(db.empresas.filter((empresa) => empresa.activa).map((empresa) => empresa.id));

  return db.pedidosAceptados
    .filter((ped) => !!ped.fechaAceptacion && empresasActivas.has(ped.empresaId) && (!empresas || empresas.includes(ped.empresaId)))
    .map<PedidoAceptadoResumen>((ped) => {
      const empresa = db.empresas.find((e) => e.id === ped.empresaId);
      const items = ped.items
        .map((item) => {
          const comp = db.componentes.find((c) => c.id === item.componenteId);
          const comprometido = allocatedQuantity(db, ped.id, item.id);
          return {
            id: item.id,
            componenteId: item.componenteId,
            numeroParte: comp?.numeroParte ?? item.componenteId,
            componenteNombre: comp?.nombre ?? item.componenteId,
            cantidad: item.cantidad,
            saldoParaOrden: Math.max(0, item.cantidad - comprometido),
          };
        })
        .filter((item) => item.saldoParaOrden > 0);

      return {
        id: ped.id,
        empresaId: ped.empresaId,
        empresaNombre: empresa?.nombre ?? ped.empresaId,
        referencia: ped.referencia,
        fechaAceptacion: ped.fechaAceptacion,
        fechaAprobada: ped.fechaAprobada,
        items,
      };
    })
    .filter((ped) => ped.items.length > 0 && (
      [ped.referencia, ped.empresaNombre].some((value) => value.toLowerCase().includes(term)) ||
      ped.items.some((item) => item.numeroParte.toLowerCase().includes(term))
    ))
    .sort((a, b) => b.fechaAceptacion.localeCompare(a.fechaAceptacion) || a.id.localeCompare(b.id));
}

function allocatedQuantity(db: SycloxDatabase, pedidoId: string, itemId: string, exceptId?: string) {
  return db.ordenes
    .filter((order) => order.pedidoId === pedidoId && order.pedidoItemId === itemId && order.id !== exceptId)
    .reduce((total, order) => total + order.cantidad, 0);
}

function invalidOrder(campo: string, mensaje: string): never {
  throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail: mensaje, errors: [{ campo, mensaje }] });
}

function orderConflict(code: string, detail: string): never {
  throw new DomainError({ status: 409, code, detail });
}

function orderId(value: unknown, campo: string): string {
  if (typeof value !== 'string' || !value.trim()) invalidOrder(campo, 'Identificador requerido.');
  return value.trim();
}

function orderQuantity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    invalidOrder('cantidad', 'La cantidad debe ser un entero positivo.');
  }
  return value;
}

function requiredDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    invalidOrder('fechaRequerida', 'Fecha requerida inválida.');
  }
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    invalidOrder('fechaRequerida', 'Fecha requerida inválida.');
  }
  return value;
}

function orderPriority(value: unknown): PrioridadOrden {
  if (value !== 'alta' && value !== 'normal') invalidOrder('prioridad', 'Prioridad no admitida.');
  return value;
}

function requirePedido(db: SycloxDatabase, actor: Actor, id: string) {
  const pedido = db.pedidosAceptados.find((item) => item.id === id);
  if (!pedido) orderConflict('PEDIDO_NO_APTO', 'La referencia no está aceptada.');
  assertEmpresaScope(actor, pedido.empresaId);
  if (!pedido.fechaAceptacion || !db.empresas.some((empresa) => empresa.id === pedido.empresaId && empresa.activa)) {
    orderConflict('PEDIDO_NO_APTO', 'La referencia no está habilitada para fabricar.');
  }
  return pedido;
}

export async function crearOrden(actor: Actor, input: Record<string, unknown>, idempotencyKey: string) {
  requirePermission(actor, 'ordenes.crear');
  const pedidoId = orderId(input.pedidoId, 'pedidoId');
  const pedidoItemId = input.pedidoItemId === undefined ? undefined : orderId(input.pedidoItemId, 'pedidoItemId');
  const componenteId = orderId(input.componenteId, 'componenteId');
  const cantidad = orderQuantity(input.cantidad);
  const fechaRequerida = requiredDate(input.fechaRequerida);
  const prioridad = input.prioridad === undefined ? 'normal' : orderPriority(input.prioridad);

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: '/ordenes',
    idempotencyKey,
    payloadHash: hashPayload({ pedidoId, pedidoItemId, componenteId, cantidad, fechaRequerida, prioridad }),
    authorize: (db) => { requirePedido(db, actor, pedidoId); },
    execute(db) {
      const pedido = requirePedido(db, actor, pedidoId);
      const items = pedido.items.filter((item) =>
        item.componenteId === componenteId && (pedidoItemId === undefined || item.id === pedidoItemId),
      );
      if (items.length !== 1 || !db.componentes.some((componente) => componente.id === componenteId)) {
        orderConflict('PEDIDO_NO_APTO', 'El componente debe corresponder a un ítem único de la referencia.');
      }
      const [item] = items;
      if (allocatedQuantity(db, pedidoId, item.id) + cantidad > item.cantidad) {
        orderConflict('SALDO_INSUFICIENTE', 'La cantidad excede el saldo del ítem.');
      }
      const id = `ord-${randomUUID()}`;
      let numeroOrden: string;
      do {
        numeroOrden = `OP-${++db.contadores.orden}`;
      } while (db.ordenes.some((order) => order.numeroOrden === numeroOrden));
      const now = new Date().toISOString();
      const orden: OrdenRecord = {
        id, numeroOrden, pedidoId, pedidoItemId: item.id,
        empresaId: pedido.empresaId, componenteId, cantidad, saldo: cantidad, fechaRequerida,
        fechaPrevista: null, prioridad, estado: 'pendiente', operacionFinalId: null, observacion: '',
        version: 1, creadaPor: actor.usuarioId, creadaEn: now,
        actualizadaPor: actor.usuarioId, actualizadaEn: now,
      };
      db.ordenes.push(orden);
      return { status: 201, data: toOrdenListadoItem(db, orden), location: `/api/v1/ordenes/${id}` };
    },
  });
}

export async function editarOrden(actor: Actor, key: string, input: Record<string, unknown>) {
  requirePermission(actor, 'ordenes.editar');
  const { versionEsperada } = input;
  if (typeof versionEsperada !== 'number' || !Number.isSafeInteger(versionEsperada) || versionEsperada < 1) {
    invalidOrder('versionEsperada', 'Versión esperada inválida.');
  }
  const cantidad = input.cantidad === undefined ? undefined : orderQuantity(input.cantidad);
  const fechaRequerida = input.fechaRequerida === undefined ? undefined : requiredDate(input.fechaRequerida);
  const prioridad = input.prioridad === undefined ? undefined : orderPriority(input.prioridad);
  if (cantidad === undefined && fechaRequerida === undefined && prioridad === undefined) {
    invalidOrder('orden', 'Indica al menos un campo a modificar.');
  }
  return withTransaction((db) => {
    const orden = requireScopedOrder(db, actor, key);
    if (orden.version !== versionEsperada) orderConflict('VERSION_DESACTUALIZADA', 'La orden cambió. Actualiza la versión.');
    if (orden.estado !== 'pendiente') orderConflict('ESTADO_NO_PERMITE', 'Solo se pueden editar órdenes pendientes.');
    if (cantidad !== undefined) {
      const pedido = requirePedido(db, actor, orden.pedidoId);
      const item = pedido.items.find((entry) => entry.id === orden.pedidoItemId && entry.componenteId === orden.componenteId);
      if (!item) orderConflict('PEDIDO_NO_APTO', 'El ítem de origen ya no es apto.');
      if (allocatedQuantity(db, pedido.id, item.id, orden.id) + cantidad > item.cantidad) {
        orderConflict('SALDO_INSUFICIENTE', 'La cantidad excede el saldo del ítem.');
      }
      orden.cantidad = cantidad;
      orden.saldo = cantidad;
    }
    orden.fechaRequerida = fechaRequerida ?? orden.fechaRequerida;
    orden.prioridad = prioridad ?? orden.prioridad;
    orden.version++;
    orden.actualizadaPor = actor.usuarioId;
    orden.actualizadaEn = new Date().toISOString();
    return toOrdenListadoItem(db, orden);
  });
}
