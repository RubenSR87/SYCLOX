import { notFound } from 'next/navigation';
import { PortalReportDetail, portalReportId } from '@/modules/portal/report-views';
import { listarPedidosPortal } from '@/modules/portal/portal-service';
import { requirePortalRequestsActor } from '@/modules/portal/requests-service';

export const dynamic = 'force-dynamic';

export default async function PortalReportPage({
  params,
}: {
  params: Promise<{ reporte: string }>;
}) {
  const actor = await requirePortalRequestsActor();
  const { reporte } = await params;
  if (reporte !== portalReportId) notFound();

  const pedidos = await listarPedidosPortal(actor, {}, { pagina: 1, limite: 50 });
  if (!pedidos.items.some((p) => p.referencia === 'PED-0127')) notFound();

  return <PortalReportDetail />;
}
