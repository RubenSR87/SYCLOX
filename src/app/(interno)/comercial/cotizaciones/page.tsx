import { QuoteList } from '@/modules/comercial/commercial-views';
import { listarCotizaciones } from '@/modules/comercial/quote-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { parsePagination } from '@/server/http/response';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/comercial/cotizaciones');
  const { estado, pagina } = await searchParams;
  const estadoFilter = queryValue(estado);
  const pageNum = queryValue(pagina);
  const pagination = parsePagination(new URLSearchParams(pageNum ? { pagina: pageNum } : {}));

  const result = await listarCotizaciones(
    actor,
    { estado: estadoFilter || undefined },
    pagination,
  );
  return (
    <QuoteList
      items={result.items}
      estadoFilter={estadoFilter}
      permisos={actor.permisos}
      canCreateQuote={hasPermission(actor, 'cotizaciones.editar')}
    />
  );
}
