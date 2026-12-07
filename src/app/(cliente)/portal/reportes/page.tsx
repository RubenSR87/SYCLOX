import { PortalReports } from '@/modules/portal/report-views';
import { requirePortalRequestsActor } from '@/modules/portal/requests-service';
import { listarReportesPortal } from '@/modules/posventa/post-sale-service';

export const dynamic = 'force-dynamic';

export default async function PortalReportsPage() {
  const actor = await requirePortalRequestsActor();
  const result = await listarReportesPortal(actor, {}, { pagina: 1, limite: 50 });

  return (
    <PortalReports
      empresaNombre={actor.empresaNombre ?? 'Portal cliente'}
      reportes={result.items}
    />
  );
}
