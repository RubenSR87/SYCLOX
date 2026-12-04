import { notFound } from 'next/navigation';
import { OrderForm } from '@/modules/produccion/order-views';
import { obtenerOrdenAutorizada } from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function EditOrderPage({
  params,
}: {
  params: Promise<{ orden: string }>;
}) {
  const actor = await requireInternalPageAccess('/produccion/[orden]/editar');
  const { orden } = await params;

  let order: Awaited<ReturnType<typeof obtenerOrdenAutorizada>>;
  try {
    order = await obtenerOrdenAutorizada(actor, orden, 'ordenes.editar');
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return <OrderForm order={order} pedidos={[]} />;
}
