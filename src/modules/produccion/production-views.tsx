import { ArrowLeft, CalendarDays, ClipboardList, Factory, ListChecks, Package, Plus, Ruler, Timer } from 'lucide-react';
import { ButtonLink, Callout, DataCells, PageHeading, Panel, Progress, RowLink, Status } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';
import { completion, orders, type DemoOrder } from './demo';
import { OrderCollection } from './order-collection';

export function ProductionView({ phase, priority, date }: { phase: string; priority: string; date: string }) {
  const matching = orders.filter((order) => (!phase || order.phase === phase)
    && (!priority || order.priority === priority)
    && (!date || order.date.split('/').reverse().join('-') === date));
  return (
    <>
      <PageHeading title="Órdenes de fabricación" description="Consulta prioridades, etapas y avance de las órdenes.">
        <ButtonLink href="/produccion/planta" icon={Factory}>Trabajo en planta</ButtonLink>
        <ButtonLink href="/produccion/nueva-orden" icon={Plus} variant="primary">Nueva orden</ButtonLink>
      </PageHeading>
      <div className="stack">
        <Panel title="Filtros de órdenes" icon={ListChecks}>
          <div className="panel-body">
            <form action="/produccion" className="filter-form">
              <div className="field"><label htmlFor="fase-op">Etapa</label><select id="fase-op" name="fase" defaultValue={phase}><option value="">Todas</option>{orders.map((order) => <option key={order.phase}>{order.phase}</option>)}</select></div>
              <div className="field"><label htmlFor="prioridad-op">Prioridad</label><select id="prioridad-op" name="prioridad" defaultValue={priority}><option value="">Todas</option><option>Alta</option><option>Normal</option></select></div>
              <div className="field"><label htmlFor="fecha-op">Fecha programada</label><input id="fecha-op" name="fecha" type="date" defaultValue={date} /></div>
              <button className="button button--dark" type="submit">Filtrar</button>
            </form>
          </div>
        </Panel>
        <Panel title="Listado de órdenes" icon={ClipboardList} tools={<Status>{matching.length} órdenes</Status>}><OrderCollection items={matching} /></Panel>
      </div>
    </>
  );
}

export function ScheduleView({ order }: { order: DemoOrder }) {
  return (
    <>
      <PageHeading title="Programación de operaciones" eyebrow={order.id} description="Asigna manualmente la secuencia, los recursos y el turno.">
        <ButtonLink href={'/produccion/' + order.id} icon={ArrowLeft}>Volver a la orden</ButtonLink>
      </PageHeading>
      <div className="columns">
        <Panel title="Operación prevista" icon={CalendarDays}>
          <div className="panel-body">
            <PreviewForm action="Simular programación" fields={[
              { name: 'prog-secuencia', label: 'Secuencia', kind: 'number', min: 1, initial: '2', required: true },
              { name: 'prog-operacion', label: 'Operación', initial: 'Mecanizado CNC', required: true },
              { name: 'prog-maquina', label: 'Máquina prevista', initial: 'Torno CNC-02', required: true },
              { name: 'prog-operario', label: 'Operario asignado', required: true },
              { name: 'prog-fecha', label: 'Fecha del turno', kind: 'date', required: true },
              { name: 'prog-turno', label: 'Turno', kind: 'select', options: ['Mañana', 'Tarde'], required: true },
              { name: 'prog-fin', label: 'Finalización estimada', kind: 'date' },
              { name: 'prog-prioridad', label: 'Prioridad', kind: 'select', options: ['Normal', 'Alta'], initial: order.priority },
            ]} />
          </div>
        </Panel>
        <Callout title="Ejemplo de conflicto de turno" icon={CalendarDays}>Si el torno o el operario ya tiene un turno asignado, Planeamiento deberá revisar el cruce.</Callout>
      </div>
    </>
  );
}

export function PlantView() {
  const order = orders[0];
  const percent = completion(order);
  return (
    <>
      <PageHeading title="Trabajo asignado en planta" description="Torno CNC-02 · Turno mañana">
        <ButtonLink href="/produccion" icon={ClipboardList}>Órdenes de fabricación</ButtonLink>
      </PageHeading>
      <div className="columns">
        <div className="stack">
          <Panel title="Orden asignada" icon={Factory} tools={<Status tone="accent">Prioridad alta</Status>}>
            <div className="panel-body stack">
              <span className="mono muted">{order.id} · {order.part}</span>
              <h2>{order.piece}</h2>
              <DataCells items={[
                { label: 'Operación', value: 'Mecanizado CNC' },
                { label: 'Tolerancia objetivo', value: '±0.012 mm' },
                { label: 'Estado de la orden', value: 'En mecanizado' },
              ]} />
            </div>
          </Panel>
          <Panel title="Lote en producción" icon={Timer} tools={<span className="mono">{percent}%</span>}>
            <div className="panel-body stack">
              <strong className="metric-value">{order.completed} / {order.quantity} <small>uds.</small></strong>
              <Progress label="Piezas procesadas del lote" value={percent} />
              <ButtonLink href={'/produccion/' + order.id + '/avances'} variant="primary" icon={Plus} className="plant-action">Registrar avance</ButtonLink>
            </div>
          </Panel>
        </div>
        <Panel title="Referencias de trabajo" icon={Ruler}>
          <ul className="records">
            <li><strong>Ficha y plano vigente</strong><RowLink href={'/catalogo/' + order.part + '?vista=documentos'} label="Ver plano ilustrativo" /></li>
            <li><strong>Control de calidad</strong><RowLink href={'/calidad/' + order.id} label="Ver estado de calidad" /></li>
            <li><strong>Consumos de la orden</strong><RowLink href={'/materiales/' + order.id} label="Ver consumos de la orden" /></li>
          </ul>
        </Panel>
      </div>
    </>
  );
}

export function ProgressView({ order }: { order: DemoOrder }) {
  return (
    <>
      <PageHeading title="Avances de producción" eyebrow={order.id} description={order.piece}>
        <ButtonLink href={'/produccion/' + order.id} icon={ArrowLeft}>Volver a la orden</ButtonLink>
      </PageHeading>
      <div className="columns">
        <Panel title="Registrar avance" icon={Factory}>
          <div className="panel-body">
            <PreviewForm action="Simular registro" fields={[
              { name: 'avance-operacion', label: 'Operación asignada', initial: order.phase, required: true },
              { name: 'avance-maquina', label: 'Máquina utilizada', required: true },
              { name: 'avance-cantidad', label: 'Cantidad procesada', kind: 'number', min: 1, required: true, hint: 'Saldo de ejemplo: ' + (order.quantity - order.completed) + ' unidades.' },
              { name: 'avance-minutos', label: 'Tiempo utilizado (min)', kind: 'number', min: 1, required: true },
              { name: 'avance-nota', label: 'Observación o motivo de ajuste', kind: 'textarea' },
            ]} />
          </div>
        </Panel>
        <Panel title="Historial y ajustes" icon={Package}>
          <ul className="records">
            <li><div className="record-copy"><strong>Último avance acumulado</strong><p>Cantidad registrada para la orden de ejemplo</p></div><Status tone={order.tone}>{order.completed} uds.</Status></li>
          </ul>
          <div className="panel-body small muted">Las correcciones autorizadas deberán conservar el valor original y el motivo.</div>
        </Panel>
      </div>
    </>
  );
}
