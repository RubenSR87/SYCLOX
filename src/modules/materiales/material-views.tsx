import { ArrowLeft, FileSpreadsheet, Package } from 'lucide-react';
import type { OrdenListadoItem } from '@/modules/produccion/orders-service';
import {
  ButtonLink,
  EmptyState,
  PageHeading,
  Panel,
  RowLink,
  Status,
} from '@/ui/primitives';
import { buildOperationalStageFlow, buildOrderFlowSteps } from '@/modules/flujo/workflow-config';
import type { PermisoCodigo } from '@/server/db/types';
import { hasPermission } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { listarConsumos } from './materials-service';
import type { Actor } from '@/server/auth/actor';
import { MaterialsClient } from './materials-client';

export function MaterialsList({
  ordenes,
  permisos = [],
  canImport = false,
}: {
  ordenes: OrdenListadoItem[];
  permisos?: readonly PermisoCodigo[];
  canImport?: boolean;
}) {
  const flow = permisos.length
    ? buildOperationalStageFlow({ activeStageId: 'materiales', permisos })
    : { steps: [], previous: null, next: null };

  return (
    <>
      <PageHeading
        title="Consumos de materiales"
        description="Consulta consumos por material y unidad, ajustes auditados y totales por orden."
      >
        {canImport && (
          <ButtonLink href="/materiales/importaciones" icon={FileSpreadsheet} variant="primary">
            Importar consumos (CSV / XLSX)
          </ButtonLink>
        )}
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo operativo HANEX"
          title="Materiales en la secuencia"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}
      <Panel
        title="Seleccionar orden"
        icon={Package}
        tools={<Status>{ordenes.length} órdenes</Status>}
      >
        {ordenes.length ? (
          <ul className="records">
            {ordenes.map((order) => (
              <li key={order.id}>
                <div className="record-copy">
                  <strong className="code">
                    {order.numeroOrden} · {order.numeroParte}
                  </strong>
                  <p>
                    {order.componenteNombre} · {order.empresaNombre}
                  </p>
                </div>
                <RowLink
                  href={'/materiales/' + order.numeroOrden}
                  label={'Ver consumos de ' + order.numeroOrden}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Sin órdenes disponibles">
            No existen órdenes visibles en tu ámbito.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}

export async function MaterialDetail({
  order,
  actor,
  materiales,
}: {
  order: OrdenListadoItem;
  actor: Actor;
  materiales: { id: string; nombre: string }[];
}) {
  const result = await listarConsumos(actor, order.id, { pagina: 1, limite: 20 });
  const data = {
    consumos: result.items,
    totales: result.meta.totales,
    ordenCerrada: result.meta.ordenCerrada,
    total: result.meta.total,
  };
  const orderFlow = buildOrderFlowSteps({
    numeroOrden: order.numeroOrden,
    estadoOrden: order.estado,
    activeStepId: 'materiales',
    permisos: actor.permisos,
  });

  return (
    <>
      <PageHeading
        title="Consumos por orden"
        eyebrow={order.numeroOrden}
        description={`${order.componenteNombre} · ${order.empresaNombre}`}
      >
        <ButtonLink href="/materiales" icon={ArrowLeft}>
          Materiales
        </ButtonLink>
        {hasPermission(actor, 'ordenes.leer') && (
          <ButtonLink href={'/produccion/' + order.numeroOrden}>Ver orden</ButtonLink>
        )}
      </PageHeading>
      <FlowStepper
        eyebrow={`Flujo de orden · ${order.numeroOrden}`}
        title="Secuencia operativa"
        steps={orderFlow.steps}
        previous={orderFlow.previous}
        next={orderFlow.next}
      />
      <MaterialsClient
        ordenId={order.id}
        ordenCerrada={data.ordenCerrada}
        materiales={materiales}
        initialConsumos={data.consumos}
        initialTotalConsumos={data.total}
        initialTotales={data.totales}
        canCreate={hasPermission(actor, 'materiales.consumos.crear')}
        canAdjust={hasPermission(actor, 'materiales.consumos.ajustar')}
      />
    </>
  );
}
