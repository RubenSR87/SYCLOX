import { notFound } from 'next/navigation';
import { QuoteEditor } from '@/modules/comercial/quote-editor';
import {
  obtenerCotizacion,
  obtenerVersionCotizacion,
} from '@/modules/comercial/quote-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import { DomainError } from '@/server/http/problem';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function QuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ cotizacion: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/comercial/cotizaciones');
  const [{ cotizacion: cotId }, { version: versionQuery }] = await Promise.all([
    params,
    searchParams,
  ]);

  async function loadQuoteData() {
    const cotizacion = await obtenerCotizacion(actor, cotId);
    const targetVersionId = queryValue(versionQuery) || cotizacion.versionActualId;
    const version = await obtenerVersionCotizacion(actor, cotizacion.id, targetVersionId);

    const db = await readState();
    const compId =
      cotizacion.origen.tipo === 'componente'
        ? cotizacion.origen.componenteId
        : cotizacion.origen.componenteId;
    const comp = compId ? db.componentes.find((c) => c.id === compId) : undefined;
    return { cotizacion, version, comp };
  }

  let loaded: Awaited<ReturnType<typeof loadQuoteData>>;
  try {
    loaded = await loadQuoteData();
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return (
    <QuoteEditor
      cotizacion={loaded.cotizacion}
      version={loaded.version}
      componente={
        loaded.comp
          ? {
              numeroParte: loaded.comp.numeroParte,
              nombre: loaded.comp.nombre,
              foto: loaded.comp.foto,
            }
          : null
      }
      canEdit={hasPermission(actor, 'cotizaciones.editar')}
      canSendReview={hasPermission(actor, 'cotizaciones.enviar_revision')}
      permisos={actor.permisos}
    />
  );
}
