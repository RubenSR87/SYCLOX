import { OrderForm } from '@/modules/produccion/order-views';
import { listarPedidosAceptadosDisponibles } from '@/modules/produccion/orders-service';
import { requireActorWithAmbito } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function NewOrderPage() {
  const actor = await requireActorWithAmbito('interno');
  const pedidos = await listarPedidosAceptadosDisponibles(actor);
  return <OrderForm pedidos={pedidos} />;
}
