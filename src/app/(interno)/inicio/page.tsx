import type { Metadata } from 'next';
import { Dashboard } from '@/modules/inicio/dashboard';
import { obtenerResumenOperativo } from '@/modules/inicio/dashboard-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { queryValue } from '@/ui/query';

export const metadata: Metadata = { title: 'Dashboard de producción' };
export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/inicio');
  const { fecha, turnoId, prioridad, filtro } = await searchParams;
  const resolvedPrioridad =
    queryValue(prioridad) || (queryValue(filtro) === 'atraso' ? 'alta' : '');

  const resumen = await obtenerResumenOperativo(actor, {
    fecha: queryValue(fecha) || undefined,
    turnoId: queryValue(turnoId) || undefined,
    prioridad: resolvedPrioridad || undefined,
  });

  return <Dashboard resumen={resumen} actorNombre={actor.nombre} executive={hasPermission(actor, 'produccion.supervision.leer')} />;
}
