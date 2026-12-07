import { ArrowLeft } from 'lucide-react';
import { ButtonLink, PageHeading } from '@/ui/primitives';
import type { OrdenListadoItem } from './orders-service';
import { listarRecepciones } from '@/modules/calidad/quality-service';
import { buildOrderFlowSteps } from '@/modules/flujo/workflow-config';
import { hasPermission } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import type { Actor } from '@/server/auth/actor';
import { PdfDocumentsPanel } from '@/modules/comercial/pdf-documents-panel';
import { ReceptionFormClient } from './reception-form-client';

export async function ReceptionView({ order, actor }: { order: OrdenListadoItem; actor: Actor }) {
  const result = await listarRecepciones(actor, order.id, { pagina: 1, limite: 20 });
  const summary = {
    ordenId: order.id,
    versionOrden: result.meta.versionOrden,
    lotes: result.meta.lotes,
    recepciones: result.items,
    totalRecepciones: result.meta.total,
    resumenOrigen: result.meta.resumenOrigen,
    entregaCliente: result.meta.entregaCliente,
  };
  const orderFlow = buildOrderFlowSteps({
    numeroOrden: order.numeroOrden,
    estadoOrden: order.estado,
    activeStepId: 'recepcion',
    permisos: actor.permisos,
    calidadLiberada: (order.liberadas ?? 0) >= order.cantidad && order.cantidad > 0,
    recepcionCompletada: (order.recibidas ?? 0) >= order.cantidad && order.cantidad > 0,
  });

  return (
    <>
      <PageHeading
        title="Recepción interna por lote"
        eyebrow={order.numeroOrden}
        description={`${order.componenteNombre} · ${order.empresaNombre}`}
      >
        <ButtonLink href="/produccion/recepciones" icon={ArrowLeft}>
          Recepciones
        </ButtonLink>
        {hasPermission(actor, 'calidad.inspecciones.leer') && (
          <ButtonLink href={'/calidad/' + order.numeroOrden}>Ver calidad</ButtonLink>
        )}
      </PageHeading>
      <FlowStepper
        eyebrow={`Flujo de orden · ${order.numeroOrden}`}
        title="Secuencia operativa"
        steps={orderFlow.steps}
        previous={orderFlow.previous}
        next={orderFlow.next}
      />
      <ReceptionFormClient
        ordenId={order.id}
        numeroOrden={order.numeroOrden}
        componenteId={order.componenteId}
        numeroParte={order.numeroParte}
        initialSummary={summary}
        canReceive={hasPermission(actor, 'produccion.recepciones.crear')}
        canDeliver={hasPermission(actor, 'ordenes.entregar')}
        ordenCantidad={order.cantidad}
        estadoOrden={order.estado}
        initialEntrega={result.meta.entregaCliente ?? null}
      />
      <PdfDocumentsPanel
        mode="orden"
        resourceId={order.id}
        codigoReferencia={order.referenciaPedido || order.numeroOrden}
        empresaNombre={order.empresaNombre}
        highlighted={summary.recepciones.length > 0}
        canDownloadComprobante={false}
        canGenerateRemision
      />
    </>
  );
}
