import { notFound } from 'next/navigation';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';
import { ProgressView } from '@/modules/produccion/production-views';
import { obtenerResumenAvancesOrden } from '@/modules/produccion/progress-service';

export const dynamic = 'force-dynamic';

export default async function ProgressPage({
  params,
}: {
  params: Promise<{ orden: string }>;
}) {
  const actor = await requireInternalPageAccess('/produccion/[orden]/avances');
  const { orden } = await params;

  let data: Awaited<ReturnType<typeof obtenerResumenAvancesOrden>>;
  try {
    data = await obtenerResumenAvancesOrden(actor, orden);
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return (
    <ProgressView
      orden={data.orden}
      operaciones={data.operaciones}
      avances={data.avances}
      maquinas={data.maquinas}
      canAdjust={hasPermission(actor, 'produccion.avances.ajustar')}
      canReadOrder={hasPermission(actor, 'ordenes.leer')}
    />
  );
}
