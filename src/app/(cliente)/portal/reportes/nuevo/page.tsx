import { PortalReportForm } from '@/modules/portal/report-views';
import { listarPedidosPortal } from '@/modules/portal/portal-service';
import { requirePortalRequestsActor } from '@/modules/portal/requests-service';

export const dynamic = 'force-dynamic';

export default async function NewPortalReportPage() {
  const actor = await requirePortalRequestsActor();
  const pedidos = await listarPedidosPortal(actor, {}, { pagina: 1, limite: 50 });

  return (
    <PortalReportForm
      empresaNombre={actor.empresaNombre ?? 'Portal cliente'}
      pedidos={pedidos.items}
    />
  );
}
