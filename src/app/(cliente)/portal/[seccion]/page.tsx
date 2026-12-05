import { notFound } from 'next/navigation';
import {
  PortalCotizacionesList,
  PortalPedidosList,
  PortalSolicitudesList,
} from '@/modules/portal/portal-views';
import {
  listarAceptacionesCotizacionesPortal,
  listarCotizacionesPortal,
  listarPedidosPortal,
} from '@/modules/portal/portal-service';
import {
  listarSolicitudesPortal,
  requirePortalRequestsActor,
} from '@/modules/portal/requests-service';

export const dynamic = 'force-dynamic';

export default async function PortalSectionPage({
  params,
}: {
  params: Promise<{ seccion: string }>;
}) {
  const actor = await requirePortalRequestsActor();
  const { seccion } = await params;

  if (seccion === 'solicitudes') {
    const res = await listarSolicitudesPortal(actor, {}, { pagina: 1, limite: 50 });
    return (
      <PortalSolicitudesList
        empresaNombre={actor.empresaNombre ?? 'Portal cliente'}
        items={res.items}
      />
    );
  }

  if (seccion === 'cotizaciones') {
    const [res, aceptaciones] = await Promise.all([
      listarCotizacionesPortal(actor, { pagina: 1, limite: 50 }),
      listarAceptacionesCotizacionesPortal(actor),
    ]);
    return (
      <PortalCotizacionesList
        empresaNombre={actor.empresaNombre ?? 'Portal cliente'}
        items={res.items}
        aceptaciones={aceptaciones}
      />
    );
  }

  if (seccion === 'pedidos') {
    const res = await listarPedidosPortal(actor, {}, { pagina: 1, limite: 50 });
    return (
      <PortalPedidosList
        empresaNombre={actor.empresaNombre ?? 'Portal cliente'}
        items={res.items}
      />
    );
  }

  notFound();
}
