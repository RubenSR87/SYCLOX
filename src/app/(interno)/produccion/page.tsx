import { ProductionView } from '@/modules/produccion/production-views';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { parsePagination } from '@/server/http/response';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function ProductionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/produccion');
  const { estado, fase, prioridad, desde, hasta, fecha, pagina } = await searchParams;

  const selectedEstado = queryValue(estado) || queryValue(fase);
  const selectedPrioridad = queryValue(prioridad).toLowerCase();
  const selectedDesde = queryValue(desde) || queryValue(fecha);
  const selectedHasta = queryValue(hasta) || queryValue(fecha);
  const pageNum = queryValue(pagina);
  const pagination = parsePagination(new URLSearchParams(pageNum ? { pagina: pageNum } : {}));

  const result = await listarOrdenes(
    actor,
    {
      estado: selectedEstado || undefined,
      prioridad: selectedPrioridad === 'alta' || selectedPrioridad === 'normal' ? selectedPrioridad : undefined,
      desde: selectedDesde || undefined,
      hasta: selectedHasta || undefined,
    },
    pagination,
  );

  return (
    <ProductionView
      estado={selectedEstado}
      prioridad={selectedPrioridad}
      desde={selectedDesde}
      hasta={selectedHasta}
      items={result.items}
      meta={result.meta}
      canCreate={hasPermission(actor, 'ordenes.crear')}
      permisos={actor.permisos}
    />
  );
}
