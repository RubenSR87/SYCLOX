import { notFound } from 'next/navigation';
import { OrderForm } from '@/modules/produccion/order-views';
import {
  listarPedidosAceptadosDisponibles,
  obtenerOrdenAutorizada,
} from '@/modules/produccion/orders-service';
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

  let loaded: {
    order: Awaited<ReturnType<typeof obtenerOrdenAutorizada>>;
    pedidos: Awaited<ReturnType<typeof listarPedidosAceptadosDisponibles>>;
  };
  try {
    const [order, pedidos] = await Promise.all([
      obtenerOrdenAutorizada(actor, orden),
      listarPedidosAceptadosDisponibles(actor),
    ]);
    loaded = { order, pedidos };
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return <OrderForm order={loaded.order} pedidos={loaded.pedidos} />;
}
