import { PortalHome } from '@/modules/portal/portal-views';
import { listarCotizacionesPortal, listarPedidosPortal } from '@/modules/portal/portal-service';
import {
  listarSolicitudesPortal,
  requirePortalRequestsActor,
} from '@/modules/portal/requests-service';

export const dynamic = 'force-dynamic';

export default async function PortalPage() {
  const actor = await requirePortalRequestsActor();
  const [solicitudes, cotizaciones, pedidos] = await Promise.all([
    listarSolicitudesPortal(actor, {}, { pagina: 1, limite: 1 }),
    listarCotizacionesPortal(actor, { pagina: 1, limite: 1 }),
    listarPedidosPortal(actor, {}, { pagina: 1, limite: 1 }),
  ]);

  return (
    <PortalHome
      empresaNombre={actor.empresaNombre ?? 'Portal cliente'}
      totales={{
        solicitudes: solicitudes.meta.total,
        cotizaciones: cotizaciones.meta.total,
        pedidos: pedidos.meta.total,
      }}
    />
  );
}
