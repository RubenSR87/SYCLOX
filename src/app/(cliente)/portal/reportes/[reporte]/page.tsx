import { notFound } from 'next/navigation';
import { PortalReportDetail, portalReportId } from '@/modules/portal/report-views';

export default async function PortalReportPage({ params }: { params: Promise<{ reporte: string }> }) {
  if ((await params).reporte !== portalReportId) notFound();
  return <PortalReportDetail />;
}
