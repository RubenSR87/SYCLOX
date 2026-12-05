import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import type { Metadata } from 'next';
import { CatalogView } from '@/modules/catalogo/catalog-views';
import { listarComponentes } from '@/modules/catalogo/catalog-service';
import { parsePagination } from '@/server/http/response';
import { queryValue } from '@/ui/query';

export const metadata: Metadata = { title: 'Catálogo técnico' };
export const dynamic = 'force-dynamic';

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/catalogo');
  const { q, materialId, material, procesoId, proceso, pagina } = await searchParams;

  const query = queryValue(q);
  const selectedMaterial = queryValue(materialId) || queryValue(material);
  const selectedProceso = queryValue(procesoId) || queryValue(proceso);
  const pageNum = queryValue(pagina);
  const pagination = parsePagination(new URLSearchParams(pageNum ? { pagina: pageNum } : {}));

  const result = await listarComponentes(
    actor,
    {
      q: query,
      materialId: selectedMaterial,
      procesoId: selectedProceso,
    },
    pagination,
  );

  return (
    <CatalogView
      query={query}
      materialId={selectedMaterial}
      procesoId={selectedProceso}
      items={result.items}
      meta={result.meta}
      materiales={result.opciones.materiales}
      procesos={result.opciones.procesos}
      canCreate={hasPermission(actor, 'catalogo.crear')}
    />
  );
}
