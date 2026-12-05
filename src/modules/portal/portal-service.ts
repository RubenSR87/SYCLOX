import type { Actor } from '@/server/auth/actor';
import { crearPedidoAceptadoDesdeCotizacion } from '@/modules/comercial/quote-service';
import { requirePermission } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type { CotizacionPublica, PedidoAceptadoRecord, SycloxDatabase } from '@/server/db/types';
import { hashPayload, runIdempotentTransaction } from '@/server/http/idempotency';
import { DomainError } from '@/server/http/problem';
import { paginateSlice, type PaginationMeta, type PaginationParams } from '@/server/http/response';

export type EstadoPedidoPublico = 'aceptado' | 'en_fabricacion' | 'entregado';

export interface PedidoPublicoResumen {
  id: string;
  referencia: string;
  estado: EstadoPedidoPublico;
  fechaAprobada: string | null;
  cantidadTotal: number;
}

export interface PedidoPublicoDetalle extends PedidoPublicoResumen {
  entregas: {
    id: string;
    componenteId: string;
    numeroParte: string;
    referencia: string;
    fechaEntrega: string;
  }[];
}

function derivePedidoPublicoEstado(
  db: SycloxDatabase,
  pedido: PedidoAceptadoRecord,
): EstadoPedidoPublico {
  const ordenes = db.ordenes.filter((o) => o.pedidoId === pedido.id);
  const entregas = db.entregas.filter((e) => e.pedidoId === pedido.id);

  if (entregas.length > 0 && (ordenes.length === 0 || ordenes.every((o) => o.estado === 'entregada'))) {
    return 'entregado';
  }
  if (
    ordenes.some(
      (o) =>
        o.estado === 'programada' ||
        o.estado === 'en_produccion' ||
        o.estado === 'pendiente_calidad' ||
        o.estado === 'entregada',
    )
  ) {
    return 'en_fabricacion';
  }
  return 'aceptado';
}

function assertClienteActor(actor: Actor): string {
  if (actor.ambito !== 'cliente' || !actor.empresaId) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'Acceso reservado para el portal de clientes.',
    });
  }
  return actor.empresaId;
}

export async function listarCotizacionesPortal(
  actor: Actor,
  pagination: PaginationParams,
): Promise<{ items: CotizacionPublica[]; meta: PaginationMeta }> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.cotizaciones.leer');

  const db = await readState();
  const cotizacionesById = new Map(db.cotizaciones.map((c) => [c.id, c]));

  const publicaciones = db.publicacionesCotizacion
    .filter((pub) => {
      if (!pub.activa) return false;
      const cot = cotizacionesById.get(pub.cotizacionId);
      if (!cot || cot.empresaId !== empresaId) return false;
      return cot.versionPublicadaId === pub.versionId;
    })
    .sort((a, b) => b.publicadaEn.localeCompare(a.publicadaEn) || b.id.localeCompare(a.id))
    .map<CotizacionPublica>((pub) => ({
      id: pub.vista.id,
      codigo: pub.vista.codigo,
      versionPublicada: pub.vista.versionPublicada,
      importeTotal: pub.vista.importeTotal,
      moneda: pub.vista.moneda,
      fechaAprobada: pub.vista.fechaAprobada,
    }));

  return paginateSlice(publicaciones, pagination);
}

export async function obtenerCotizacionPortal(
  actor: Actor,
  cotizacionIdOrCodigo: string,
): Promise<CotizacionPublica> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.cotizaciones.leer');

  const db = await readState();
  const cot =
    db.cotizaciones.find((c) => c.id === cotizacionIdOrCodigo) ??
    db.cotizaciones.find(
      (c) => c.codigo.toUpperCase() === cotizacionIdOrCodigo.trim().toUpperCase(),
    );

  if (!cot || cot.empresaId !== empresaId || !cot.versionPublicadaId) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La cotización publicada no está disponible para tu empresa.',
    });
  }

  const pub = db.publicacionesCotizacion.find(
    (p) => p.cotizacionId === cot.id && p.versionId === cot.versionPublicadaId && p.activa,
  );
  if (!pub) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La cotización aún no cuenta con una publicación activa.',
    });
  }

  return {
    id: pub.vista.id,
    codigo: pub.vista.codigo,
    versionPublicada: pub.vista.versionPublicada,
    importeTotal: pub.vista.importeTotal,
    moneda: pub.vista.moneda,
    fechaAprobada: pub.vista.fechaAprobada,
  };
}

export async function listarPedidosPortal(
  actor: Actor,
  filters: { estado?: string },
  pagination: PaginationParams,
): Promise<{ items: PedidoPublicoResumen[]; meta: PaginationMeta }> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.pedidos.leer');

  const db = await readState();
  const estadoFilter = filters.estado?.trim() || '';

  const pedidos = db.pedidosAceptados
    .filter((p) => p.empresaId === empresaId)
    .sort((a, b) => b.fechaAceptacion.localeCompare(a.fechaAceptacion) || b.id.localeCompare(a.id))
    .map<PedidoPublicoResumen>((p) => ({
      id: p.id,
      referencia: p.referencia,
      estado: derivePedidoPublicoEstado(db, p),
      fechaAprobada: p.fechaAprobada,
      cantidadTotal: p.items.reduce((acc, item) => acc + item.cantidad, 0),
    }))
    .filter((p) => !estadoFilter || p.estado === estadoFilter);

  return paginateSlice(pedidos, pagination);
}

export async function obtenerPedidoPortal(
  actor: Actor,
  pedidoIdOrRef: string,
): Promise<PedidoPublicoDetalle> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.pedidos.leer');

  const db = await readState();
  const pedido =
    db.pedidosAceptados.find((p) => p.id === pedidoIdOrRef) ??
    db.pedidosAceptados.find(
      (p) => p.referencia.toUpperCase() === pedidoIdOrRef.trim().toUpperCase(),
    );

  if (!pedido || pedido.empresaId !== empresaId) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El pedido solicitado no existe o no pertenece a tu empresa.',
    });
  }

  const entregas = db.entregas
    .filter((e) => e.pedidoId === pedido.id && e.empresaId === empresaId)
    .map((e) => {
      const comp = db.componentes.find((c) => c.id === e.componenteId);
      return {
        id: e.id,
        componenteId: e.componenteId,
        numeroParte: comp?.numeroParte ?? e.componenteId,
        referencia: e.referencia,
        fechaEntrega: e.fechaEntrega,
      };
    });

  return {
    id: pedido.id,
    referencia: pedido.referencia,
    estado: derivePedidoPublicoEstado(db, pedido),
    fechaAprobada: pedido.fechaAprobada,
    cantidadTotal: pedido.items.reduce((acc, item) => acc + item.cantidad, 0),
    entregas,
  };
}

export interface AceptacionCotizacionPortal {
  cotizacionId: string;
  pedidoId: string;
  referencia: string;
  estado: EstadoPedidoPublico;
  fechaAceptacion: string;
}

export async function listarAceptacionesCotizacionesPortal(
  actor: Actor,
): Promise<Record<string, AceptacionCotizacionPortal>> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.cotizaciones.leer');

  const db = await readState();
  const result: Record<string, AceptacionCotizacionPortal> = {};

  for (const cot of db.cotizaciones) {
    if (cot.empresaId !== empresaId || !cot.versionPublicadaId) continue;
    const versionIds = new Set(
      db.versionesCotizacion.filter((v) => v.cotizacionId === cot.id).map((v) => v.id),
    );
    const pedido =
      db.pedidosAceptados.find(
        (p) => p.empresaId === empresaId && p.versionCotizacionId === cot.versionPublicadaId,
      ) ??
      db.pedidosAceptados.find(
        (p) =>
          p.empresaId === empresaId &&
          p.versionCotizacionId !== null &&
          versionIds.has(p.versionCotizacionId),
      );
    if (!pedido) continue;
    result[cot.id] = {
      cotizacionId: cot.id,
      pedidoId: pedido.id,
      referencia: pedido.referencia,
      estado: derivePedidoPublicoEstado(db, pedido),
      fechaAceptacion: pedido.fechaAceptacion,
    };
  }

  return result;
}

export async function obtenerAceptacionCotizacionPortal(
  actor: Actor,
  cotizacionIdOrCodigo: string,
): Promise<AceptacionCotizacionPortal | null> {
  const map = await listarAceptacionesCotizacionesPortal(actor);
  if (map[cotizacionIdOrCodigo]) return map[cotizacionIdOrCodigo];

  const db = await readState();
  const cot = db.cotizaciones.find(
    (c) =>
      c.empresaId === actor.empresaId &&
      c.codigo.toUpperCase() === cotizacionIdOrCodigo.trim().toUpperCase(),
  );
  return cot ? map[cot.id] ?? null : null;
}

export async function aceptarCotizacionPortal(
  actor: Actor,
  cotizacionIdOrCodigo: string,
  idempotencyKey: string | null,
): Promise<{ status: number; data: { pedido: PedidoPublicoResumen; yaAceptada: boolean } }> {
  const empresaId = assertClienteActor(actor);
  requirePermission(actor, 'portal.cotizaciones.leer');
  requirePermission(actor, 'portal.pedidos.leer');

  const preDb = await readState();
  const preCot =
    preDb.cotizaciones.find((c) => c.id === cotizacionIdOrCodigo) ??
    preDb.cotizaciones.find(
      (c) => c.codigo.toUpperCase() === cotizacionIdOrCodigo.trim().toUpperCase(),
    );
  if (!preCot || preCot.empresaId !== empresaId || !preCot.versionPublicadaId) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La cotización publicada no está disponible para tu empresa.',
    });
  }

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: `/api/v1/portal/cotizaciones/${preCot.id}/aceptar`,
    idempotencyKey,
    payloadHash: hashPayload({ cotizacionId: preCot.id, empresaId }),
    execute: (db) => {
      const cot = db.cotizaciones.find((c) => c.id === preCot.id);
      if (!cot || cot.empresaId !== empresaId || !cot.versionPublicadaId) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'La cotización publicada no está disponible para tu empresa.',
        });
      }

      const pub = db.publicacionesCotizacion.find(
        (p) => p.cotizacionId === cot.id && p.versionId === cot.versionPublicadaId && p.activa,
      );
      const version = db.versionesCotizacion.find(
        (v) => v.id === cot.versionPublicadaId && v.cotizacionId === cot.id,
      );
      if (!pub || !version) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'La cotización aún no cuenta con una publicación activa.',
        });
      }

      const { pedido, yaExistia } = crearPedidoAceptadoDesdeCotizacion(
        db,
        cot,
        version,
        pub,
        actor.usuarioId,
      );

      return {
        status: yaExistia ? 200 : 201,
        data: {
          pedido: {
            id: pedido.id,
            referencia: pedido.referencia,
            estado: derivePedidoPublicoEstado(db, pedido),
            fechaAprobada: pedido.fechaAprobada,
            cantidadTotal: pedido.items.reduce((acc, item) => acc + item.cantidad, 0),
          },
          yaAceptada: yaExistia,
        },
      };
    },
  });
}
