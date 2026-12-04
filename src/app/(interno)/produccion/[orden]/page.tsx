import { requireInternalPageAccess } from '@/server/auth/guards';
import { notFound } from 'next/navigation';
import { findOrder, orders } from '@/modules/produccion/demo';
import { OrderView } from '@/modules/produccion/order-views';

export function generateStaticParams() {
  return orders.map(({ id }) => ({ orden: id }));
}

export default async function OrderPage({ params }: { params: Promise<{ orden: string }> }) {
  await requireInternalPageAccess('/produccion');
  const order = findOrder((await params).orden);
  if (!order) notFound();
  return <OrderView order={order} />;
}
