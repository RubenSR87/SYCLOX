import { PortalReportForm } from '@/modules/portal/report-views';
import { requirePortalRequestsActor } from '@/modules/portal/requests-service';
import { listarPedidosConEntregasPortal } from '@/modules/posventa/post-sale-service';

export const dynamic = 'force-dynamic';

export default async function NewPortalReportPage() {
  const actor = await requirePortalRequestsActor();
  const pedidos = await listarPedidosConEntregasPortal(actor);

  return (
    <PortalReportForm
      empresaNombre={actor.empresaNombre ?? 'Portal cliente'}
      pedidos={pedidos}
    />
  );
}
