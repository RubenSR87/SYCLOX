import { requireInternalPageAccess } from '@/server/auth/guards';
import { OrderForm } from '@/modules/produccion/order-views';

export default async function NewOrderPage() {
  await requireInternalPageAccess('/produccion/nueva-orden');
  return <OrderForm />;
}
