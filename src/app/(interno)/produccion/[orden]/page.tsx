import { notFound } from 'next/navigation';
import { OrderView } from '@/modules/produccion/order-views';
import { obtenerOrdenAutorizada } from '@/modules/produccion/orders-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function OrderPage({
  params,
}: {
  params: Promise<{ orden: string }>;
}) {
  const actor = await requireInternalPageAccess('/produccion');
  const { orden } = await params;

  let order: Awaited<ReturnType<typeof obtenerOrdenAutorizada>>;
  try {
    order = await obtenerOrdenAutorizada(actor, orden);
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return (
    <OrderView
      order={order}
      permisos={actor.permisos}
      canEdit={hasPermission(actor, 'ordenes.editar')}
      canSchedule={hasPermission(actor, 'produccion.programar')}
    />
  );
}
