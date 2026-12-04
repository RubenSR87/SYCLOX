import { notFound } from 'next/navigation';
import { obtenerOrdenAutorizada } from '@/modules/produccion/orders-service';
import { ReceptionView } from '@/modules/produccion/reception-views';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function ReceptionOrderPage({
  params,
}: {
  params: Promise<{ orden: string }>;
}) {
  const actor = await requireInternalPageAccess('/produccion/[orden]/recepcion');
  const { orden } = await params;

  let order: Awaited<ReturnType<typeof obtenerOrdenAutorizada>>;
  try {
    order = await obtenerOrdenAutorizada(actor, orden, 'produccion.recepciones.leer');
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return <ReceptionView order={order} actor={actor} />;
}
