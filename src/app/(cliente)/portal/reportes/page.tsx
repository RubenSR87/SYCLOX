import { PortalReports } from '@/modules/portal/report-views';
import { listarPedidosPortal } from '@/modules/portal/portal-service';
import { requirePortalRequestsActor } from '@/modules/portal/requests-service';

export const dynamic = 'force-dynamic';

export default async function PortalReportsPage() {
  const actor = await requirePortalRequestsActor();
  const pedidos = await listarPedidosPortal(actor, {}, { pagina: 1, limite: 50 });
  const hasSampleReport = pedidos.items.some((p) => p.referencia === 'PED-0127');

  return (
    <PortalReports
      empresaNombre={actor.empresaNombre ?? 'Portal cliente'}
      hasSampleReport={hasSampleReport}
    />
  );
}
