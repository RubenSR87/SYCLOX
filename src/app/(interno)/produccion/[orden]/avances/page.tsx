import { notFound } from 'next/navigation';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';
import { ProgressView } from '@/modules/produccion/production-views';
import { obtenerResumenAvancesOrden } from '@/modules/produccion/progress-service';

export const dynamic = 'force-dynamic';

export default async function ProgressPage({
  params,
  searchParams,
}: {
  params: Promise<{ orden: string }>;
  searchParams: Promise<{ operacion?: string }>;
}) {
  const actor = await requireInternalPageAccess('/produccion/[orden]/avances');
  const [{ orden }, { operacion }] = await Promise.all([params, searchParams]);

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
      canCreateEvents={hasPermission(actor, 'produccion.eventos.crear')}
      canCreateProgress={hasPermission(actor, 'produccion.avances.crear')}
      permisos={actor.permisos}
      initialOperacionId={data.operaciones.find((item) => item.id === operacion)?.id}
      actorId={actor.usuarioId}
      materialBaseId={data.materialBaseId}
      materiales={data.materiales}
      reportesMaterial={data.reportesMaterial}
    />
  );
}
