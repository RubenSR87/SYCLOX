import Link from 'next/link';
import type { PermisoCodigo } from '@/server/db/types';
import { buildOperationalStageFlow, buildOrderFlowSteps } from '@/modules/flujo/workflow-config';
import { FlowStepper } from '@/ui/flow-stepper';
import {
  ArrowLeft,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Pencil,
  Timer,
} from 'lucide-react';
import {
  ButtonLink,
  DataCells,
  PageHeading,
  Panel,
  Progress,
  RowLink,
  Status,
} from '@/ui/primitives';
import {
  estadoOrdenOperativoLabel,
  formatIsoDateShort,
  type OrdenListadoItem,
  type PedidoAceptadoResumen,
} from './orders-service';
import { OrderFormClient } from './order-form-client';

export function OrderForm({
  order,
  pedidos,
  permisos = [],
}: {
  order?: OrdenListadoItem;
  pedidos: PedidoAceptadoResumen[];
  permisos?: readonly PermisoCodigo[];
}) {
  const stageFlow = !order && permisos.length > 0
    ? buildOperationalStageFlow({ activeStageId: 'planeamiento', permisos })
    : null;

  return (
    <>
      <PageHeading
        title={order ? 'Editar orden de fabricación' : 'Nueva orden de fabricación'}
        eyebrow={order?.numeroOrden}
        description="Vincula la referencia aceptada, la empresa cliente y el componente."
      >
        <ButtonLink
          href={order ? '/produccion/' + order.numeroOrden : '/produccion'}
          icon={ArrowLeft}
        >
          Volver
        </ButtonLink>
      </PageHeading>
      {stageFlow && stageFlow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo operativo HANEX"
          title="Emisión de orden y paso a programación"
          steps={stageFlow.steps}
          previous={stageFlow.previous}
          next={stageFlow.next}
          compact
        />
      )}
      <Panel title="Datos de orden" icon={ClipboardList}>
        <div className="panel-body">
          <OrderFormClient order={order} pedidos={pedidos} />
        </div>
      </Panel>
    </>
  );
}

export function OrderView({
  order,
  canEdit,
  canSchedule,
  permisos = [],
}: {
  order: OrdenListadoItem;
  canEdit: boolean;
  canSchedule: boolean;
  permisos?: readonly PermisoCodigo[];
}) {
  const url = '/produccion/' + order.numeroOrden;
  const st = estadoOrdenOperativoLabel(order);
  const percent =
    order.cantidad > 0 ? Math.round((order.completadas / order.cantidad) * 100) : 0;
  const hasPerm = (p: PermisoCodigo) => permisos.includes(p);
  const canReadCatalog = hasPerm('catalogo.leer');
  const canReadSchedule = hasPerm('produccion.programacion.leer');
  const canReadProgress = hasPerm('produccion.avances.leer');
  const canReadQuality = hasPerm('calidad.inspecciones.leer');
  const canReadReceptions = hasPerm('produccion.recepciones.leer');
  const canReadMaterials = hasPerm('materiales.consumos.leer');
  const orderFlow = buildOrderFlowSteps({
    numeroOrden: order.numeroOrden,
    estadoOrden: order.estado,
    activeStepId: 'orden',
    permisos,
    calidadLiberada: (order.liberadas ?? 0) >= order.cantidad && order.cantidad > 0,
    recepcionCompletada: (order.recibidas ?? 0) >= order.cantidad && order.cantidad > 0,
  });

  return (
    <>
      <PageHeading
        title={order.componenteNombre}
        eyebrow={order.numeroOrden}
        description={`${order.empresaNombre} · ${order.referenciaPedido}`}
      >
        <ButtonLink href="/produccion" icon={ArrowLeft}>
          Órdenes
        </ButtonLink>
        {canEdit && order.estado === 'pendiente' && (
          <ButtonLink href={url + '/editar'} icon={Pencil}>
            Editar orden
          </ButtonLink>
        )}
        {canReadSchedule && (
          <ButtonLink href={url + '/programacion'} icon={CalendarDays} variant="primary">
            {canSchedule ? 'Programar operaciones' : 'Consultar programación'}
          </ButtonLink>
        )}
      </PageHeading>
      <FlowStepper
        eyebrow={`Flujo de orden · ${order.numeroOrden}`}
        title="Secuencia operativa"
        steps={orderFlow.steps}
        previous={orderFlow.previous}
        next={orderFlow.next}
      />
      <div className="columns">
        <Panel
          title="Ejecución registrada"
          icon={Timer}
          tools={<Status tone={st.tone}>{st.label}</Status>}
        >
          <div className="panel-body stack">
            <DataCells
              items={[
                { label: 'Cantidad solicitada', value: `${order.cantidad} uds.` },
                { label: 'Procesadas (última op.)', value: `${order.completadas} uds.` },
                { label: 'Saldo', value: `${order.saldo} uds.` },
                { label: 'Fecha requerida', value: formatIsoDateShort(order.fechaRequerida) },
                { label: 'Prioridad', value: order.prioridad === 'alta' ? 'Alta' : 'Normal' },
                {
                  label: 'Componente',
                  value: canReadCatalog ? (
                    <Link className="text-link" href={'/catalogo/' + order.numeroParte}>
                      {order.numeroParte}
                    </Link>
                  ) : (
                    order.numeroParte
                  ),
                },
              ]}
            />
            <Progress label={'Progreso de ' + order.numeroOrden} value={percent} tone={st.tone} />
          </div>
        </Panel>
        <Panel title="Registros asociados" icon={ClipboardList}>
          <ul className="records">
            {canReadProgress && (
              <li>
                <strong>Avances y cronómetro de planta</strong>
                <RowLink href={url + '/avances'} label="Ver avances de producción" />
              </li>
            )}
            {canReadQuality && (
              <li>
                <strong>Inspecciones y liberación de calidad</strong>
                <RowLink href={'/calidad/' + order.numeroOrden} label="Ver inspecciones" />
              </li>
            )}
            {canReadReceptions && (
              <li>
                <strong>Recepción interna</strong>
                <RowLink href={url + '/recepcion'} label="Registrar o consultar recepciones" />
              </li>
            )}
            {canReadMaterials && (
              <li>
                <strong>Consumos de materiales</strong>
                <RowLink href={'/materiales/' + order.numeroOrden} label="Ver consumos" />
              </li>
            )}
            <li>
              <strong>Recorrido de producción</strong>
              <RowLink href={'/produccion/recorrido?orden=' + encodeURIComponent(order.numeroOrden)} label="Ver recorrido de la orden" />
            </li>
          </ul>
          <div className="panel-body small muted">
            <ClipboardCheck size={14} style={{ display: 'inline', marginRight: '6px' }} />
            Versión actual de orden: v{order.version}
          </div>
        </Panel>
      </div>
    </>
  );
}
