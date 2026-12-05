import { notFound } from 'next/navigation';
import { RequestDetail } from '@/modules/comercial/commercial-views';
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

  return (
    <RequestDetail
      request={detail}
      permisos={actor.permisos}
      canCreateQuote={hasPermission(actor, 'cotizaciones.editar')}
    />
  );
}
