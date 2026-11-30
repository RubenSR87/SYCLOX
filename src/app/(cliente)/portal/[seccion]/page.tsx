import { notFound } from 'next/navigation';
import { PortalList } from '@/modules/portal/portal-views';

export default async function PortalSectionPage({ params }: { params: Promise<{ seccion: string }> }) {
  const { seccion } = await params;
  if (seccion !== 'solicitudes' && seccion !== 'cotizaciones' && seccion !== 'pedidos') notFound();
  return <PortalList section={seccion} />;
}
