import Link from 'next/link';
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
  estadoOrdenLabel,
  formatIsoDateShort,
  type OrdenListadoItem,
  type PedidoAceptadoResumen,
} from './orders-service';
import { OrderFormClient } from './order-form-client';

export function OrderForm({
  order,
  pedidos,
}: {
  order?: OrdenListadoItem;
  pedidos: PedidoAceptadoResumen[];
}) {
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
      <Panel title="Datos de orden" icon={ClipboardList}>
        <div className="panel-body">
          <OrderFormClient order={order} pedidos={pedidos} />
        </div>
      </Panel>
    </>
  );
}

export function OrderView({ order, canEdit, canSchedule }: { order: OrdenListadoItem; canEdit: boolean; canSchedule: boolean }) {
  const url = '/produccion/' + order.numeroOrden;
  const st = estadoOrdenLabel(order.estado);
  const percent =
    order.cantidad > 0 ? Math.round((order.completadas / order.cantidad) * 100) : 0;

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
        <ButtonLink href={url + '/programacion'} icon={CalendarDays} variant="primary">
          {canSchedule ? 'Programar operaciones' : 'Consultar programación'}
        </ButtonLink>
      </PageHeading>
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
                  value: (
                    <Link className="text-link" href={'/catalogo/' + order.numeroParte}>
                      {order.numeroParte}
                    </Link>
                  ),
                },
              ]}
            />
            <Progress label={'Progreso de ' + order.numeroOrden} value={percent} tone={st.tone} />
          </div>
        </Panel>
        <Panel title="Registros asociados" icon={ClipboardList}>
          <ul className="records">
            <li>
              <strong>Avances y cronómetro de planta</strong>
              <RowLink href={url + '/avances'} label="Ver avances de producción" />
            </li>
            <li>
              <strong>Inspecciones y liberación de calidad</strong>
              <RowLink href={'/calidad/' + order.numeroOrden} label="Ver inspecciones" />
            </li>
            <li>
              <strong>Recepción interna (HU17)</strong>
              <RowLink href={url + '/recepcion'} label="Registrar o consultar recepciones" />
            </li>
            <li>
              <strong>Consumos de materiales</strong>
              <RowLink href={'/materiales/' + order.numeroOrden} label="Ver consumos" />
            </li>
            <li>
              <strong>Recorrido sintético de referencia</strong>
              <RowLink href="/produccion/recorrido" label="Ver recorrido sintético" />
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
