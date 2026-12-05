import { MaterialsList } from '@/modules/materiales/material-views';
import { listarResumenMaterialesPorOrden } from '@/modules/materiales/materials-service';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function MaterialsPage() {
  const actor = await requireInternalPageAccess('/materiales');
  const res = await listarOrdenes(actor, {}, { pagina: 1, limite: 50 }, 'materiales.consumos.leer');
  const resumenPorOrden = await listarResumenMaterialesPorOrden(
    actor,
    res.items.map((o) => o.id),
  );
  return (
    <MaterialsList
      ordenes={res.items}
      resumenPorOrden={resumenPorOrden}
      permisos={actor.permisos}
      canImport={actor.permisos.includes('materiales.importar')}
    />
  );
}
