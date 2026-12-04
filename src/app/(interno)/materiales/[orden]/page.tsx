import { requireInternalPageAccess } from '@/server/auth/guards';
import { notFound } from 'next/navigation';
import { MaterialDetail } from '@/modules/materiales/material-views';
import { findOrder } from '@/modules/produccion/demo';

export default async function MaterialOrderPage({ params }: { params: Promise<{ orden: string }> }) {
  await requireInternalPageAccess('/materiales');
  const order = findOrder((await params).orden);
  if (!order) notFound();
  return <MaterialDetail order={order} />;
}
