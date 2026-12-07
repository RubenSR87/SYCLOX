import { notFound } from 'next/navigation';
import { QuoteList } from '@/modules/comercial/commercial-views';
import { listarCotizaciones, obtenerPedidoAceptadoDeCotizacion } from '@/modules/comercial/quote-service';
import { obtenerSolicitudComercial, type SolicitudComercialDetalle } from '@/modules/portal/requests-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import { DomainError } from '@/server/http/problem';
import { parsePagination } from '@/server/http/response';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/comercial/cotizaciones');
  const { estado, pagina, solicitud } = await searchParams;
  const estadoFilter = queryValue(estado);
  const solicitudParam = queryValue(solicitud);
  const pageNum = queryValue(pagina);
  const pagination = parsePagination(new URLSearchParams(pageNum ? { pagina: pageNum } : {}));

  let selectedSolicitud: SolicitudComercialDetalle | null = null;
  if (solicitudParam) {
    try {
      selectedSolicitud = await obtenerSolicitudComercial(actor, solicitudParam);
    } catch (error) {
      if (error instanceof DomainError && error.status === 404) {
        notFound();
      }
      throw error;
    }
  }

  const [result, db] = await Promise.all([
    listarCotizaciones(
      actor,
      {
        estado: estadoFilter || undefined,
        solicitudId: selectedSolicitud?.id,
      },
      pagination,
    ),
    readState(),
  ]);

  const pedidosPorCotizacion: Record<string, { referencia: string }> = {};
  for (const item of result.items) {
    const rawCot = db.cotizaciones.find((c) => c.id === item.id);
    if (!rawCot) continue;
    const ped = obtenerPedidoAceptadoDeCotizacion(db, rawCot);
    if (ped) {
      pedidosPorCotizacion[item.id] = { referencia: ped.referencia };
    }
  }

  return (
    <QuoteList
      items={result.items}
      estadoFilter={estadoFilter}
      selectedSolicitud={selectedSolicitud}
      pedidosPorCotizacion={pedidosPorCotizacion}
      permisos={actor.permisos}
      canCreateQuote={hasPermission(actor, 'cotizaciones.editar')}
      canPublish={hasPermission(actor, 'cotizaciones.publicar')}
      canDecide={hasPermission(actor, 'cotizaciones.decidir')}
    />
  );
}
