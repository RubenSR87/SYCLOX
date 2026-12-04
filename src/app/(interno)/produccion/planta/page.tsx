import { PlantView } from '@/modules/produccion/production-views';
import { listarAsignacionesPlanta } from '@/modules/produccion/progress-service';
import { requireInternalPageAccess } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function PlantPage() {
  const actor = await requireInternalPageAccess('/produccion/planta');
  const result = await listarAsignacionesPlanta(actor, {}, { pagina: 1, limite: 25 });
  return <PlantView asignaciones={result.items} actorNombre={actor.nombre} permisos={actor.permisos} />;
}
