import { NewInspection } from '@/modules/calidad/quality-views';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function NewInspectionPage() {
  const actor = await requireInternalPageAccess('/calidad/inspecciones/nueva');
  const res = await listarOrdenes(actor, {}, { pagina: 1, limite: 50 }, 'calidad.inspecciones.crear');
  return (
    <NewInspection
      ordenes={res.items.map((o) => ({
        id: o.id,
        numeroOrden: o.numeroOrden,
        componenteId: o.componenteId,
        numeroParte: o.numeroParte,
      }))}
    />
  );
}
