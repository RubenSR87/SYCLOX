import { ArrowLeft } from 'lucide-react';
import { ButtonLink, PageHeading } from '@/ui/primitives';
import type { OrdenListadoItem } from './orders-service';
import { createSyntheticQualityAndReceptionPorts } from './reception-port';
import { ReceptionFormClient } from './reception-form-client';

export async function ReceptionView({ order }: { order: OrdenListadoItem }) {
  const ports = createSyntheticQualityAndReceptionPorts({
    ordenId: order.id,
    numeroOrden: order.numeroOrden,
    componenteId: order.componenteId,
    numeroParte: order.numeroParte,
  });
  const res = await ports.receptionPort.listarRecepciones(order.id);
  const summary = res.ok
    ? res.data
    : { ordenId: order.id, versionOrden: order.version, lotes: [], recepciones: [] };

  return (
    <>
      <PageHeading
        title="Recepción interna por lote (HU17)"
        eyebrow={order.numeroOrden}
        description={`${order.componenteNombre} · ${order.empresaNombre}`}
      >
        <ButtonLink href={'/produccion/' + order.numeroOrden} icon={ArrowLeft}>
          Volver a la orden
        </ButtonLink>
        <ButtonLink href={'/calidad/' + order.numeroOrden}>Ver calidad</ButtonLink>
      </PageHeading>
      <ReceptionFormClient
        ordenId={order.id}
        numeroOrden={order.numeroOrden}
        componenteId={order.componenteId}
        numeroParte={order.numeroParte}
        initialSummary={summary}
      />
    </>
  );
}
