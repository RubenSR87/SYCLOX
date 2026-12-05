import { QualityList } from '@/modules/calidad/quality-views';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function QualityPage() {
  const actor = await requireInternalPageAccess('/calidad');
  const res = await listarOrdenes(actor, {}, { pagina: 1, limite: 50 }, 'calidad.inspecciones.leer');
  return (
    <QualityList
      ordenes={res.items}
      canCreate={hasPermission(actor, 'calidad.inspecciones.crear')}
      permisos={actor.permisos}
    />
  );
}
