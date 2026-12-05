import { ArrowLeft } from 'lucide-react';
import { ButtonLink, PageHeading } from '@/ui/primitives';
import type { OrdenListadoItem } from './orders-service';
import { listarRecepciones } from '@/modules/calidad/quality-service';
import type { Actor } from '@/server/auth/actor';
import { ReceptionFormClient } from './reception-form-client';

export async function ReceptionView({ order, actor }: { order: OrdenListadoItem; actor: Actor }) {
  const result = await listarRecepciones(actor, order.id, { pagina: 1, limite: 100 });
  const summary = { ordenId: order.id, versionOrden: result.meta.versionOrden, lotes: result.meta.lotes, recepciones: result.items };

  return (
    <>
      <PageHeading
        title="Recepción interna por lote (HU17)"
        eyebrow={order.numeroOrden}
        description={`${order.componenteNombre} · ${order.empresaNombre}`}
      >
        <ButtonLink href="/produccion/recepciones" icon={ArrowLeft}>
          Recepciones
        </ButtonLink>
        {actor.permisos.includes('calidad.inspecciones.leer') && <ButtonLink href={'/calidad/' + order.numeroOrden}>Ver calidad</ButtonLink>}
      </PageHeading>
      <ReceptionFormClient
        ordenId={order.id}
        numeroOrden={order.numeroOrden}
        componenteId={order.componenteId}
        numeroParte={order.numeroParte}
        initialSummary={summary}
        canReceive={actor.permisos.includes('produccion.recepciones.crear')}
      />
    </>
  );
}
