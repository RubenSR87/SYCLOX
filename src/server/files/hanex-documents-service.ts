import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireScopedOrder } from '@/modules/produccion/orders-service';
import type { Actor } from '@/server/auth/actor';
import {
  assertEmpresaScope,
  requireAnyPermission,
  requirePermission,
} from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type { CotizacionRecord, SycloxDatabase } from '@/server/db/types';
import { DomainError } from '@/server/http/problem';
import { buildCotizacionComprobantePdf, buildGuiaRemisionPdf } from './hanex-pdf';

function findCotizacion(db: SycloxDatabase, key: string): CotizacionRecord | null {
  const normalized = key.trim().toUpperCase();
  return (
    db.cotizaciones.find((c) => c.id === key) ??
    db.cotizaciones.find((c) => c.codigo.toUpperCase() === normalized) ??
    null
  );
}

function addDaysIso(isoDate: string, days: number): string {
  const parsed = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return isoDate.slice(0, 10);
  return new Date(parsed + days * 86_400_000).toISOString().slice(0, 10);
}

function safeSlug(value: string): string {
  return value.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'documento';
}

function resolveQuoteItemMetadata(db: SycloxDatabase, cot: CotizacionRecord) {
  const empresa = db.empresas.find((e) => e.id === cot.empresaId);
  const compId =
    cot.origen.tipo === 'componente'
      ? cot.origen.componenteId
      : cot.origen.componenteId;
  const comp = compId ? db.componentes.find((c) => c.id === compId) : undefined;
  const origin = cot.origen;
  const solId = origin.tipo === 'solicitud' ? origin.solicitudId : null;
  const sol = solId ? db.solicitudes.find((s) => s.id === solId) : undefined;

  return {
    empresaNombre: empresa?.nombre ?? cot.empresaId,
    empresaRuc: empresa?.ruc ?? '20100114934',
    itemCodigo: comp?.numeroParte ?? cot.codigo,
    itemNumeroParte: comp?.numeroParte ?? sol?.referencia ?? cot.codigo,
    itemDescripcion: comp?.nombre ?? sol?.descripcion ?? `Fabricación ${cot.codigo}`,
  };
}

export async function generateCotizacionComprobantePdf(
  actor: Actor,
  cotizacionKey: string,
  options?: {
    versionId?: string | null;
    tipo?: string | null;
    formaPago?: string | null;
    condicionPago?: string | null;
    direccion?: string | null;
    tiempoEntrega?: string | null;
  },
): Promise<{ filename: string; pdf: Buffer }> {
  const db = await readState();
  const cot = findCotizacion(db, cotizacionKey);
  if (!cot) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La cotización solicitada no existe.',
    });
  }

  let targetVersionId: string;
  if (actor.ambito === 'cliente') {
    requirePermission(actor, 'portal.cotizaciones.leer');
    if (cot.empresaId !== actor.empresaId || !cot.versionPublicadaId) {
      throw new DomainError({
        status: 404,
        code: 'RECURSO_NO_DISPONIBLE',
        detail: 'La cotización solicitada no está disponible para tu empresa.',
      });
    }
    if (options?.versionId && options.versionId !== cot.versionPublicadaId) {
      throw new DomainError({
        status: 404,
        code: 'RECURSO_NO_DISPONIBLE',
        detail: 'La versión solicitada no está publicada.',
      });
    }
    targetVersionId = cot.versionPublicadaId;
  } else {
    requireAnyPermission(actor, ['cotizaciones.leer', 'cotizaciones.revisar']);
    assertEmpresaScope(actor, cot.empresaId);
    targetVersionId =
      options?.versionId?.trim() || cot.versionPublicadaId || cot.versionActualId;
  }

  const version = db.versionesCotizacion.find(
    (v) => v.id === targetVersionId && v.cotizacionId === cot.id,
  );
  if (!version) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La versión de cotización indicada no existe.',
    });
  }

  const meta = resolveQuoteItemMetadata(db, cot);
  const creator = db.usuarios.find((u) => u.id === version.creadaPor);
  const fechaEmision = version.creadaEn.slice(0, 10);
  const fechaVencimiento = version.fechaPropuesta ?? addDaysIso(fechaEmision, 30);
  const cantidad = Math.max(1, version.datos.cantidad);
  const totalRaw =
    version.calculo.importeTotal ?? version.calculo.costoParcialConocido ?? '0';
  const importeTotal = Number.isFinite(Number(totalRaw)) ? Number(totalRaw) : 0;
  const precioUnitarioConIgv = cantidad > 0 ? importeTotal / cantidad : 0;
  const valorUnitarioSinIgv = precioUnitarioConIgv / 1.18;

  const isBoleta = options?.tipo?.toLowerCase() === 'boleta';
  const docNumber = `${cot.codigo.replace(/^COT-/i, '')}-V${version.numero}`;

  const pdf = buildCotizacionComprobantePdf({
    codigo: cot.codigo,
    numeroDocumento: docNumber,
    tipoDocumento: isBoleta ? 'BOLETA DE VENTA COMERCIAL' : 'COTIZACIÓN COMERCIAL',
    adquirienteNombre: meta.empresaNombre,
    adquirienteRuc: meta.empresaRuc,
    adquirienteDireccion: options?.direccion?.trim() || 'LIMA - PERÚ (DIRECCIÓN REGISTRADA)',
    fechaEmision,
    fechaVencimiento,
    formaPago: options?.formaPago?.trim() || 'DEPÓSITO EN CUENTA',
    condicionPago: options?.condicionPago?.trim() || 'Factura 30 días',
    moneda: version.datos.moneda === 'USD' ? 'US Dollar' : version.datos.moneda,
    tiempoEntrega: options?.tiempoEntrega?.trim() || '6-7 DÍAS',
    vendedor: creator?.nombre ?? actor.nombre,
    itemCodigo: meta.itemCodigo,
    itemDescripcion: meta.itemDescripcion,
    itemNumeroParte: meta.itemNumeroParte,
    cantidad,
    unidadMedida: 'NIU',
    valorUnitarioSinIgv,
    descuento: 0,
    precioUnitarioConIgv,
    importeTotal,
  });

  const prefix = isBoleta ? 'HANEX-Boleta' : 'HANEX-Cotizacion';
  return {
    filename: `${prefix}-${safeSlug(cot.codigo)}-v${version.numero}.pdf`,
    pdf,
  };
}

export interface GuiaOverrides {
  destino?: string | null;
  direccionDestinatario?: string | null;
  pesoKg?: string | null;
  conductor?: string | null;
  licencia?: string | null;
  placa?: string | null;
  fechaTraslado?: string | null;
  fechaEntrega?: string | null;
  oc?: string | null;
  motivo?: string | null;
  serieNumero?: string | null;
}

function buildDigest(seed: string): string {
  return createHash('sha256').update(seed).digest('base64').slice(0, 28);
}

export async function generateCotizacionGuiaRemisionPdf(
  actor: Actor,
  cotizacionKey: string,
  overrides?: GuiaOverrides,
): Promise<{ filename: string; pdf: Buffer }> {
  requireAnyPermission(actor, [
    'cotizaciones.leer',
    'cotizaciones.revisar',
    'produccion.recepciones.leer',
    'ordenes.leer',
  ]);
  const db = await readState();
  const cot = findCotizacion(db, cotizacionKey);
  if (!cot) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La cotización solicitada no existe.',
    });
  }
  assertEmpresaScope(actor, cot.empresaId);

  const version = db.versionesCotizacion.find(
    (v) => v.id === (cot.versionPublicadaId || cot.versionActualId),
  );
  const meta = resolveQuoteItemMetadata(db, cot);
  const today = new Date().toISOString().slice(0, 10);
  const fechaEmision = version?.creadaEn.slice(0, 10) ?? today;
  const serieNumero =
    overrides?.serieNumero?.trim() ||
    `TX01-${cot.codigo.replace(/[^0-9]/g, '').slice(-4) || '519'}`;

  const pdf = buildGuiaRemisionPdf({
    serieNumero,
    destinatarioRuc: meta.empresaRuc,
    destinatarioNombre: meta.empresaNombre,
    destinatarioDireccion:
      overrides?.direccionDestinatario?.trim() || 'LIMA - PERÚ (DIRECCIÓN FISCAL DEL CLIENTE)',
    motivo: overrides?.motivo?.trim() || 'Venta',
    pesoKg: overrides?.pesoKg?.trim() || '7',
    fechaEmision,
    fechaTraslado: overrides?.fechaTraslado?.trim() || version?.fechaPropuesta || today,
    fechaEntrega: overrides?.fechaEntrega?.trim() || version?.fechaPropuesta || today,
    puntoPartida: 'JR. EGIDIO VALENTINI NRO. 629 LIMA LIMA LA VICTORIA - 150115',
    puntoDestino:
      overrides?.destino?.trim() || `SEDE ${meta.empresaNombre.toUpperCase()} - LIMA / CALLAO`,
    conductorNombre: overrides?.conductor?.trim() || 'JAVIER WALTER ORTEGA SOTO',
    conductorLicencia: overrides?.licencia?.trim() || 'Q42428889',
    vehiculoPlaca: overrides?.placa?.trim() || 'BPS703',
    itemCodigo: meta.itemCodigo,
    itemDescripcion: meta.itemDescripcion,
    itemNumeroParte: meta.itemNumeroParte,
    cantidad: version?.datos.cantidad ?? 1,
    unidadMedida: 'NIU',
    ordenCompraRef: overrides?.oc?.trim() || cot.referenciaEmite || cot.codigo,
    hashVerificacion: buildDigest(`${cot.id}:${serieNumero}:${meta.empresaRuc}`),
  });

  return {
    filename: `HANEX-GuiaRemision-${safeSlug(cot.codigo)}.pdf`,
    pdf,
  };
}

export async function generateOrdenGuiaRemisionPdf(
  actor: Actor,
  ordenKey: string,
  overrides?: GuiaOverrides & { cantidad?: number | null },
): Promise<{ filename: string; pdf: Buffer }> {
  requireAnyPermission(actor, ['produccion.recepciones.leer', 'ordenes.leer']);
  const db = await readState();
  const order = requireScopedOrder(db, actor, ordenKey);
  const empresa = db.empresas.find((e) => e.id === order.empresaId);
  const comp = db.componentes.find((c) => c.id === order.componenteId);
  const pedido = db.pedidosAceptados.find((p) => p.id === order.pedidoId);
  const receivedTotal = (db.recepciones ?? [])
    .filter((r) => r.ordenId === order.id)
    .reduce((acc, r) => acc + r.cantidad, 0);

  const qty =
    overrides?.cantidad && overrides.cantidad > 0
      ? overrides.cantidad
      : receivedTotal > 0
        ? receivedTotal
        : order.cantidad;
  const today = new Date().toISOString().slice(0, 10);
  const serieNumero =
    overrides?.serieNumero?.trim() ||
    `TX01-${order.numeroOrden.replace(/[^0-9]/g, '').slice(-4) || '520'}`;

  const pdf = buildGuiaRemisionPdf({
    serieNumero,
    destinatarioRuc: empresa?.ruc ?? '20100114934',
    destinatarioNombre: empresa?.nombre ?? order.empresaId,
    destinatarioDireccion:
      overrides?.direccionDestinatario?.trim() || 'LIMA - PERÚ (DIRECCIÓN FISCAL DEL CLIENTE)',
    motivo: overrides?.motivo?.trim() || 'Venta',
    pesoKg: overrides?.pesoKg?.trim() || '7',
    fechaEmision: today,
    fechaTraslado: overrides?.fechaTraslado?.trim() || today,
    fechaEntrega: overrides?.fechaEntrega?.trim() || order.fechaRequerida || today,
    puntoPartida: 'JR. EGIDIO VALENTINI NRO. 629 LIMA LIMA LA VICTORIA - 150115',
    puntoDestino:
      overrides?.destino?.trim() || `SEDE ${(empresa?.nombre ?? 'CLIENTE').toUpperCase()}`,
    conductorNombre: overrides?.conductor?.trim() || 'JAVIER WALTER ORTEGA SOTO',
    conductorLicencia: overrides?.licencia?.trim() || 'Q42428889',
    vehiculoPlaca: overrides?.placa?.trim() || 'BPS703',
    itemCodigo: comp?.numeroParte ?? order.numeroOrden,
    itemDescripcion: comp?.nombre ?? `Orden de fabricación ${order.numeroOrden}`,
    itemNumeroParte: comp?.numeroParte ?? order.componenteId,
    cantidad: qty,
    unidadMedida: 'NIU',
    ordenCompraRef: overrides?.oc?.trim() || pedido?.referencia || order.numeroOrden,
    hashVerificacion: buildDigest(`${order.id}:${serieNumero}:${qty}`),
  });

  return {
    filename: `HANEX-GuiaRemision-${safeSlug(order.numeroOrden)}.pdf`,
    pdf,
  };
}

export function pdfDownloadResponse(filename: string, pdf: Buffer): NextResponse {
  return new NextResponse(new Uint8Array(pdf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${filename}"`,
      'Content-Length': String(pdf.byteLength),
      'Cache-Control': 'private, no-store',
    },
  });
}
