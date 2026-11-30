import { notFound } from 'next/navigation';
import { findOrder } from '@/modules/produccion/demo';
import { ScheduleView } from '@/modules/produccion/production-views';

export default async function SchedulePage({ params }: { params: Promise<{ orden: string }> }) {
  const order = findOrder((await params).orden);
  if (!order) notFound();
  return <ScheduleView order={order} />;
}
