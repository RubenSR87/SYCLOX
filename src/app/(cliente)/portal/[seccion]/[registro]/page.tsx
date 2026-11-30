import { notFound } from 'next/navigation';
import { portalRecords } from '@/modules/portal/demo';
import { PortalDetail } from '@/modules/portal/portal-views';

export default async function PortalRecordPage({ params }: { params: Promise<{ seccion: string; registro: string }> }) {
  const { seccion, registro } = await params;
  if (seccion !== 'solicitudes' && seccion !== 'cotizaciones' && seccion !== 'pedidos') notFound();
  if (!portalRecords[seccion].some((record) => record.id === registro)) notFound();
  return <PortalDetail section={seccion} id={registro} />;
}
