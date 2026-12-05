import { notFound } from 'next/navigation';
import { RequestDetail } from '@/modules/comercial/commercial-views';
import { canViewQuotes, listarCotizaciones } from '@/modules/comercial/quote-service';
import { obtenerSolicitudComercial } from '@/modules/portal/requests-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function InternalRequestPage({
  params,
}: {
  params: Promise<{ solicitud: string }>;
}) {
  const actor = await requireInternalPageAccess('/comercial/solicitudes');
  const { solicitud } = await params;

  let detail: Awaited<ReturnType<typeof obtenerSolicitudComercial>>;
  try {
    detail = await obtenerSolicitudComercial(actor, solicitud);
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  let cotizacionesCount = 0;
  let publishedCount = 0;
  if (canViewQuotes(actor)) {
    const quotes = await listarCotizaciones(actor, { solicitudId: detail.id }, { pagina: 1, limite: 50 });
    cotizacionesCount = quotes.items.length;
    publishedCount = quotes.items.filter((q) => Boolean(q.versionPublicadaId)).length;
  }

  return (
    <RequestDetail
      request={detail}
      permisos={actor.permisos}
      canCreateQuote={hasPermission(actor, 'cotizaciones.editar')}
      cotizacionesCount={cotizacionesCount}
      publishedCount={publishedCount}
    />
  );
}
