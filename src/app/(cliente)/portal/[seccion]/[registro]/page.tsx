import { notFound } from 'next/navigation';
import {
  PortalCotizacionDetail,
  PortalPedidoDetail,
  PortalSolicitudDetail,
} from '@/modules/portal/portal-views';
import {
  obtenerAceptacionCotizacionPortal,
  obtenerCotizacionPortal,
  obtenerPedidoPortal,
} from '@/modules/portal/portal-service';
import {
  obtenerSolicitudPortal,
  requirePortalRequestsActor,
} from '@/modules/portal/requests-service';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function PortalRecordPage({
  params,
}: {
  params: Promise<{ seccion: string; registro: string }>;
}) {
  const actor = await requirePortalRequestsActor();
  const { seccion, registro } = await params;

  async function loadRecord() {
    if (seccion === 'solicitudes') {
      return { kind: 'solicitudes' as const, record: await obtenerSolicitudPortal(actor, registro) };
    }
    if (seccion === 'cotizaciones') {
      const [record, aceptacion] = await Promise.all([
        obtenerCotizacionPortal(actor, registro),
        obtenerAceptacionCotizacionPortal(actor, registro),
      ]);
      return { kind: 'cotizaciones' as const, record, aceptacion };
    }
    if (seccion === 'pedidos') {
      return { kind: 'pedidos' as const, record: await obtenerPedidoPortal(actor, registro) };
    }
    return null;
  }

  let loaded: Awaited<ReturnType<typeof loadRecord>> = null;
  try {
    loaded = await loadRecord();
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  if (!loaded) notFound();

  if (loaded.kind === 'solicitudes') {
    return <PortalSolicitudDetail record={loaded.record} />;
  }
  if (loaded.kind === 'cotizaciones') {
    return <PortalCotizacionDetail record={loaded.record} aceptacion={loaded.aceptacion} />;
  }
  return <PortalPedidoDetail record={loaded.record} />;
}
