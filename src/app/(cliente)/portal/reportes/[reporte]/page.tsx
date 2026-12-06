import { notFound } from 'next/navigation';
import { PortalReportDetail } from '@/modules/portal/report-views';
import { requirePortalRequestsActor } from '@/modules/portal/requests-service';
import { obtenerReportePortal } from '@/modules/posventa/post-sale-service';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function PortalReportPage({
  params,
}: {
  params: Promise<{ reporte: string }>;
}) {
  const actor = await requirePortalRequestsActor();
  const { reporte: reporteKey } = await params;

  let reporte: Awaited<ReturnType<typeof obtenerReportePortal>>;
  try {
    reporte = await obtenerReportePortal(actor, reporteKey);
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return <PortalReportDetail reporte={reporte} />;
}
