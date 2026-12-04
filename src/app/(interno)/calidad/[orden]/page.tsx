import { notFound } from 'next/navigation';
import { QualityDetail } from '@/modules/calidad/quality-views';
import { obtenerOrdenAutorizada } from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function QualityOrderPage({
  params,
}: {
  params: Promise<{ orden: string }>;
}) {
  const actor = await requireInternalPageAccess('/calidad');
  const { orden } = await params;

  let order: Awaited<ReturnType<typeof obtenerOrdenAutorizada>>;
  try {
    order = await obtenerOrdenAutorizada(actor, orden, 'calidad.inspecciones.leer');
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return <QualityDetail order={order} actor={actor} />;
}
