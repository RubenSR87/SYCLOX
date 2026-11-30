import { notFound } from 'next/navigation';
import { findOrder } from '@/modules/produccion/demo';
import { ProgressView } from '@/modules/produccion/production-views';

export default async function ProgressPage({ params }: { params: Promise<{ orden: string }> }) {
  const order = findOrder((await params).orden);
  if (!order) notFound();
  return <ProgressView order={order} />;
}
