import type { Actor } from '@/server/auth/actor';
import {
  assertEmpresaScope,
  canAccessEmpresa,
  requirePermission,
} from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type { EstadoOrden, OrdenRecord, PrioridadOrden, SycloxDatabase } from '@/server/db/types';
import { DomainError } from '@/server/http/problem';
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
): Promise<{ items: OrdenListadoItem[]; meta: PaginationMeta }> {
  requirePermission(actor, 'ordenes.leer');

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

export async function obtenerOrdenAutorizada(actor: Actor, ordenIdOrNumero: string): Promise<OrdenListadoItem> {
  requirePermission(actor, 'ordenes.leer');
  const db = await readState();
  const orden = findOrdenByIdOrNumero(db, ordenIdOrNumero);
  if (!orden) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La orden de fabricación solicitada no existe.',
    });
  }
  assertEmpresaScope(actor, orden.empresaId);
  return toOrdenListadoItem(db, orden);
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
): Promise<PedidoAceptadoResumen[]> {
  requirePermission(actor, 'ordenes.leer');
  const db = await readState();

  return db.pedidosAceptados
    .filter((ped) => canAccessEmpresa(actor, ped.empresaId))
    .map<PedidoAceptadoResumen>((ped) => {
      const empresa = db.empresas.find((e) => e.id === ped.empresaId);
      const items = ped.items
        .map((item) => {
          const comp = db.componentes.find((c) => c.id === item.componenteId);
          const comprometido = db.ordenes
            .filter((o) => o.pedidoItemId === item.id)
            .reduce((acc, o) => acc + o.cantidad, 0);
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
    .filter((ped) => ped.items.length > 0)
    .sort((a, b) => b.fechaAceptacion.localeCompare(a.fechaAceptacion));
}
