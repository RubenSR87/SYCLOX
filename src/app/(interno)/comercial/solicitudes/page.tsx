import { RequestList } from '@/modules/comercial/commercial-views';
import { listarSolicitudesComercial } from '@/modules/portal/requests-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { parsePagination } from '@/server/http/response';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function InternalRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/comercial/solicitudes');
  const { estado, pagina } = await searchParams;
  const estadoFilter = queryValue(estado);
  const pageNum = queryValue(pagina);
  const pagination = parsePagination(new URLSearchParams(pageNum ? { pagina: pageNum } : {}));

  const result = await listarSolicitudesComercial(
    actor,
    { estado: estadoFilter || undefined },
    pagination,
  );
  return <RequestList items={result.items} estadoFilter={estadoFilter} />;
}
