import { NewInspection } from '@/modules/calidad/quality-views';
import { estadoOrdenOperativoLabel, listarOrdenes } from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function NewInspectionPage({
  searchParams,
}: {
  searchParams: Promise<{ orden?: string }>;
}) {
  const actor = await requireInternalPageAccess('/calidad/inspecciones/nueva');
  const [{ orden }, res] = await Promise.all([
    searchParams,
    listarOrdenes(actor, {}, { pagina: 1, limite: 50 }, 'calidad.inspecciones.crear'),
  ]);

  const sorted = [...res.items].sort((a, b) => {
    const rank = (estado: string) =>
      estado === 'pendiente_calidad' ? 0 : estado === 'en_produccion' ? 1 : estado === 'entregada' ? 3 : 2;
    const diff = rank(a.estado) - rank(b.estado);
    if (diff !== 0) return diff;
    return (a.prioridad === 'alta' ? 0 : 1) - (b.prioridad === 'alta' ? 0 : 1);
  });

  return (
    <NewInspection
      initialOrden={orden}
      ordenes={sorted.map((o) => ({
        id: o.id,
        numeroOrden: o.numeroOrden,
        componenteId: o.componenteId,
        numeroParte: o.numeroParte,
        estado: o.estado,
        estadoOperativo: estadoOrdenOperativoLabel(o).label,
        liberadas: o.liberadas,
        cantidad: o.cantidad,
        completadas: o.completadas,
      }))}
    />
  );
}
