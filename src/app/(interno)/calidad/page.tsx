import { resumenCalidadPorOrden } from '@/modules/calidad/quality-service';
import { QualityList } from '@/modules/calidad/quality-views';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function QualityPage() {
  const actor = await requireInternalPageAccess('/calidad');
  const res = await listarOrdenes(actor, {}, { pagina: 1, limite: 50 }, 'calidad.inspecciones.leer');
  const resumenPorOrden = await resumenCalidadPorOrden(
    actor,
    res.items.map((o) => o.id),
  );
  return (
    <QualityList
      ordenes={res.items}
      resumenPorOrden={resumenPorOrden}
      canCreate={hasPermission(actor, 'calidad.inspecciones.crear')}
      permisos={actor.permisos}
    />
  );
}
