import { requireInternalPageAccess } from '@/server/auth/guards';
import { notFound } from 'next/navigation';
import { findOrder } from '@/modules/produccion/demo';
import { OrderForm } from '@/modules/produccion/order-views';

export default async function EditOrderPage({ params }: { params: Promise<{ orden: string }> }) {
  await requireInternalPageAccess('/produccion/[orden]/editar');
  const order = findOrder((await params).orden);
  if (!order) notFound();
  return <OrderForm order={order} />;
}
