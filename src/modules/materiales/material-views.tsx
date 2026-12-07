import { ArrowLeft, FileSpreadsheet, Layers, Package } from 'lucide-react';
import { buildOperationalStageFlow, buildOrderFlowSteps } from '@/modules/flujo/workflow-config';
import {
  estadoOrdenOperativoLabel,
  type OrdenListadoItem,
} from '@/modules/produccion/orders-service';
import type { Actor } from '@/server/auth/actor';
import { hasPermission } from '@/server/auth/guards';
import type { PermisoCodigo } from '@/server/db/types';
import { FlowStepper } from '@/ui/flow-stepper';
import {
  ButtonLink,
  EmptyState,
  PageHeading,
  Panel,
  RowLink,
  Status,
  type Tone,
} from '@/ui/primitives';
import { MaterialsClient } from './materials-client';
import {
  listarConsumos,
  listarContextoMaterialesOrden,
  type EstadoOperacionMaterial,
  type ResumenMaterialesListaOrden,
} from './materials-service';

function opMiniTone(estado: EstadoOperacionMaterial): Tone {
  switch (estado) {
    case 'completada':
      return 'good';
    case 'en_curso':
      return 'accent';
    case 'pausada':
      return 'warning';
    case 'por_iniciar':
      return 'neutral';
  }
}

function opMiniLabel(estado: EstadoOperacionMaterial): string {
  switch (estado) {
    case 'completada':
      return 'Lista';
    case 'en_curso':
      return 'En curso';
    case 'pausada':
      return 'Pausada';
    case 'por_iniciar':
      return 'Por iniciar';
  }
}

function renderOrderGroupPanel({
  title,
  emptyText,
  orders,
  resumenPorOrden,
  tone,
}: {
  title: string;
  emptyText: string;
  orders: OrdenListadoItem[];
  resumenPorOrden: Record<string, ResumenMaterialesListaOrden>;
  tone: Tone;
}) {
  return (
    <Panel title={title} icon={Package} tools={<Status tone={tone}>{orders.length}</Status>}>
      {orders.length === 0 ? (
        <div className="panel-body muted small">{emptyText}</div>
      ) : (
        <ul className="records">
          {orders.map((order) => {
            const res = resumenPorOrden[order.id];
            const orderStatus = estadoOrdenOperativoLabel(order);
            const totalesTexto =
              res && res.totalesConsumo.length > 0
                ? res.totalesConsumo.map((t) => `${t.registrado} ${t.unidad}`).join(' · ')
                : 'Sin consumos registrados';

            return (
              <li key={order.id} style={{ display: 'grid', gap: 10 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 12,
                    width: '100%',
                    flexWrap: 'wrap',
                  }}
                >
                  <div className="record-copy">
                    <strong className="code">
                      {order.numeroOrden} · {order.numeroParte}
                    </strong>
                    <p>
                      {order.componenteNombre} · {order.empresaNombre}
                      {res?.materialBaseNombre ? ` · Material base: ${res.materialBaseNombre}` : ''}
                    </p>
                    <p className="small muted">
                      Avance Planta: {order.completadas}/{order.cantidad} uds. · Consumos: {totalesTexto}
                    </p>
                  </div>

                  <div className="record-actions">
                    <Status tone={orderStatus.tone}>{orderStatus.label}</Status>
                    {res && res.reportesPendientes > 0 && (
                      <Status tone="warning">
                        {res.reportesPendientes === 1
                          ? '1 reporte desde Planta'
                          : `${res.reportesPendientes} reportes desde Planta`}
                      </Status>
                    )}
                    <Status tone={res && res.totalesConsumo.length > 0 ? 'good' : 'neutral'}>
                      {res && res.totalesConsumo.length > 0 ? totalesTexto : 'Sin consumo'}
                    </Status>
                    <RowLink
                      href={'/materiales/' + order.numeroOrden}
                      label={'Ver consumos de ' + order.numeroOrden}
                    />
                  </div>
                </div>

                {res && res.operacionesResumen.length > 0 && (
                  <div className="actions" style={{ gap: 6 }}>
                    <span className="small muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Layers size={13} aria-hidden="true" />
                      Operaciones ({res.operacionesCompletadas}/{res.totalOperaciones}):
                    </span>
                    {res.operacionesResumen.map((op) => (
                      <Status key={op.secuencia} tone={opMiniTone(op.estado)}>
                        Sec. {op.secuencia} · {op.procesoNombre} ({opMiniLabel(op.estado)})
                      </Status>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

export function MaterialsList({
  ordenes,
  resumenPorOrden = {},
  permisos = [],
  canImport = false,
}: {
  ordenes: OrdenListadoItem[];
  resumenPorOrden?: Record<string, ResumenMaterialesListaOrden>;
  permisos?: readonly PermisoCodigo[];
  canImport?: boolean;
}) {
  const flow = permisos.length
    ? buildOperationalStageFlow({ activeStageId: 'materiales', permisos })
    : { steps: [], previous: null, next: null };

  const activas = ordenes.filter((order) => {
    const res = resumenPorOrden[order.id];
    if (res?.ordenCerrada) return false;
    return (
      (res?.reportesPendientes ?? 0) > 0 ||
      order.estado === 'en_produccion' ||
      order.estado === 'pendiente_calidad'
    );
  });

  const programadas = ordenes.filter((order) => {
    const res = resumenPorOrden[order.id];
    if (res?.ordenCerrada) return false;
    return !activas.some((a) => a.id === order.id);
  });

  const cerradas = ordenes.filter((order) => Boolean(resumenPorOrden[order.id]?.ordenCerrada));

  return (
    <div className="panel-stack">
      <PageHeading
        title="Consumos de materiales"
        description="Consulta órdenes agrupadas por etapa, revisa los materiales reportados desde Planta y confirma consumos oficiales."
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

      {ordenes.length === 0 ? (
        <Panel title="Seleccionar orden" icon={Package}>
          <EmptyState title="Sin órdenes disponibles">
            No existen órdenes visibles en tu ámbito.
          </EmptyState>
        </Panel>
      ) : (
        <>
          {renderOrderGroupPanel({
            title: 'Órdenes activas en Planta o con reportes por confirmar',
            emptyText: 'No hay órdenes activas en fabricación ni reportes pendientes ahora.',
            orders: activas,
            resumenPorOrden,
            tone: 'accent',
          })}
          {renderOrderGroupPanel({
            title: 'Órdenes programadas o por iniciar',
            emptyText: 'No hay órdenes pendientes o programadas sin iniciar.',
            orders: programadas,
            resumenPorOrden,
            tone: 'neutral',
          })}
          {cerradas.length > 0 &&
            renderOrderGroupPanel({
              title: 'Órdenes cerradas (solo consulta)',
              emptyText: 'Sin órdenes cerradas.',
              orders: cerradas,
              resumenPorOrden,
              tone: 'good',
            })}
        </>
      )}
    </div>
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
  const [result, contexto] = await Promise.all([
    listarConsumos(actor, order.id, { pagina: 1, limite: 20 }),
    listarContextoMaterialesOrden(actor, order.id),
  ]);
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
    calidadLiberada: (order.liberadas ?? 0) >= order.cantidad && order.cantidad > 0,
    recepcionCompletada: (order.recibidas ?? 0) >= order.cantidad && order.cantidad > 0,
  });

  return (
    <div className="panel-stack">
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
        initialContexto={contexto}
        canCreate={hasPermission(actor, 'materiales.consumos.crear')}
        canAdjust={hasPermission(actor, 'materiales.consumos.ajustar')}
      />
    </div>
  );
}
