import Link from 'next/link';
import { ArrowLeft, CalendarDays, ClipboardList, Pencil, Timer } from 'lucide-react';
import { parts } from '@/modules/catalogo/demo';
import { ButtonLink, Callout, DataCells, PageHeading, Panel, Progress, RowLink, Status } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';
import { completion, type DemoOrder } from './demo';

export function OrderForm({ order }: { order?: DemoOrder }) {
  const componentOptions = parts.map((part) => part.id + ' · ' + part.name);
  return (
    <>
      <PageHeading title={order ? 'Editar orden de fabricación' : 'Nueva orden de fabricación'}
        eyebrow={order?.id} description="Vincula el pedido aceptado, el cliente y el componente.">
        <ButtonLink href={order ? '/produccion/' + order.id : '/produccion'} icon={ArrowLeft}>Volver</ButtonLink>
      </PageHeading>
      <Panel title="Datos de orden" icon={ClipboardList}>
        <div className="panel-body">
          <PreviewForm action={order ? 'Simular actualización' : 'Simular registro'} fields={[
            { name: 'op-pedido', label: 'Referencia del pedido aceptado', initial: order?.acceptedOrder, required: true },
            { name: 'op-cliente', label: 'Empresa cliente', initial: order?.client, required: true },
            { name: 'op-componente', label: 'Componente', kind: 'select', options: componentOptions, initial: componentOptions.find((option) => option.startsWith(order?.part + ' · ')), required: true },
            { name: 'op-cantidad', label: 'Cantidad a fabricar', kind: 'number', min: 1, initial: order?.quantity.toString(), required: true },
            { name: 'op-fecha', label: 'Fecha requerida', kind: 'date', initial: order?.date.split('/').reverse().join('-'), required: true },
            { name: 'op-prioridad', label: 'Prioridad', kind: 'select', options: ['Normal', 'Alta'], initial: order?.priority ?? 'Normal' },
          ]} />
        </div>
      </Panel>
    </>
  );
}

export function OrderView({ order }: { order: DemoOrder }) {
  const url = '/produccion/' + order.id;
  return (
    <>
      <PageHeading title={order.piece} eyebrow={order.id} description={order.client + ' · ' + order.acceptedOrder}>
        <ButtonLink href="/produccion" icon={ArrowLeft}>Órdenes</ButtonLink>
        <ButtonLink href={url + '/editar'} icon={Pencil}>Editar orden</ButtonLink>
        <ButtonLink href={url + '/programacion'} icon={CalendarDays} variant="primary">Programar operaciones</ButtonLink>
      </PageHeading>
      <div className="columns">
        <Panel title="Ejecución registrada" icon={Timer} tools={<Status tone={order.tone}>{order.phase}</Status>}>
          <div className="panel-body stack">
            <DataCells items={[
              { label: 'Cantidad solicitada', value: order.quantity + ' uds.' },
              { label: 'Cantidad procesada', value: order.completed + ' uds.' },
              { label: 'Saldo', value: (order.quantity - order.completed) + ' uds.' },
              { label: 'Fecha programada', value: order.date },
              { label: 'Prioridad', value: order.priority },
              { label: 'Componente', value: <Link className="text-link" href={'/catalogo/' + order.part}>{order.part}</Link> },
            ]} />
            <Progress label={'Progreso de ' + order.id} value={completion(order)} tone={order.tone} />
            <Callout title="Observación de taller" tone={order.delayed ? 'warning' : 'neutral'}>{order.note}</Callout>
          </div>
        </Panel>
        <Panel title="Registros asociados" icon={ClipboardList}>
          <ul className="records">
            <li><strong>Avances de producción</strong><RowLink href={url + '/avances'} label="Ver avances de producción" /></li>
            <li><strong>Inspecciones y trazabilidad</strong><RowLink href={'/calidad/' + order.id} label="Ver inspecciones" /></li>
            <li><strong>Consumos de materiales</strong><RowLink href={'/materiales/' + order.id} label="Ver consumos" /></li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
