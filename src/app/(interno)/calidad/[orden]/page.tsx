import { requireInternalPageAccess } from '@/server/auth/guards';
import { notFound } from 'next/navigation';
import { QualityDetail } from '@/modules/calidad/quality-views';
import { findOrder } from '@/modules/produccion/demo';

export default async function QualityOrderPage({ params }: { params: Promise<{ orden: string }> }) {
  await requireInternalPageAccess('/calidad');
  const order = findOrder((await params).orden);
  if (!order) notFound();
  return <QualityDetail order={order} />;
}
