import Image from 'next/image';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Boxes, CalendarClock, CheckCircle2, ClipboardList, Factory, Gauge, Plus, ShieldCheck, Workflow } from 'lucide-react';
import { OrderCollection } from '@/modules/produccion/order-collection';
import { orders } from '@/modules/produccion/demo';
import { ButtonLink, Callout, PageHeading, Panel, Progress, Status, type Tone } from '@/ui/primitives';

const metrics = [
  { label: 'Órdenes activas', value: '18', note: 'Órdenes registradas', indicator: 84, tone: 'neutral', icon: ClipboardList },
  { label: 'En producción', value: '11', note: '61% de las activas', indicator: 61, tone: 'good', icon: Factory },
  { label: 'Con atraso', value: '02', note: 'Revisar prioridades', indicator: 24, tone: 'danger', icon: AlertTriangle },
  { label: 'Componentes', value: '420', note: 'Catálogo técnico', indicator: 100, tone: 'neutral', icon: Boxes },
  { label: 'Carga programada', value: '85%', note: 'Área de mecanizado', indicator: 85, tone: 'accent', icon: Gauge },
  { label: 'Inspecciones', value: '01', note: 'Lote por inspeccionar', indicator: 35, tone: 'warning', icon: ShieldCheck },
] as const;

const phases = [
  ['4', 'Preparación', 'Corte'],
  ['7', 'Mecanizado', 'Tornos CNC'],
  ['3', 'Térmico', 'Revenido'],
  ['2', 'Acabado', 'Rectificado'],
  ['2', 'Calidad', 'Metrología'],
] as const;

const filters = [
  { title: 'Todas (3)', value: '' },
  { title: 'Con atraso (1)', value: 'atraso' },
  { title: 'En mecanizado (1)', value: 'mecanizado' },
] as const;

export function Dashboard({ filter = '' }: { filter?: string }) {
  const selected = filters.some((item) => item.value === filter) ? filter : '';
  const visible = orders.filter((order) => selected === '' ||
    (selected === 'atraso' && order.delayed) || (selected === 'mecanizado' && order.phase === 'En mecanizado'));
  return (
    <>
      <PageHeading title="Dashboard de producción" description="Supervisor de producción · Turno mañana">
        <ButtonLink href="/produccion/planta" icon={Factory}>Trabajo en planta</ButtonLink>
        <ButtonLink href="/produccion/nueva-orden" icon={Plus} variant="primary">Nueva orden</ButtonLink>
      </PageHeading>
      <div className="stack">
        <section className="image-banner">
          <Image src="/media/stitch/taller-escritorio.webp" alt="" fill sizes="(max-width: 980px) 100vw, 82vw" preload />
          <div>
            <p className="eyebrow">Centro de operaciones</p>
            <h2>Línea de mecanizado pesado</h2>
            <p>Tornos CNC y mandrinadoras · Taller central</p>
          </div>
          <div className="banner-meta"><span>Órdenes activas</span><strong>18</strong></div>
        </section>
        <section aria-labelledby="matriz">
          <div className="section-heading">
            <h2 id="matriz">Matriz de planta</h2>
            <span className="mono muted small">TURNO 01</span>
          </div>
          <div className="metric-grid">
            {metrics.map(({ label, value, note, indicator, tone, icon: Icon }) => (
              <article className={'metric metric--' + tone} key={label}>
                <div className="metric-head"><span className="metric-label">{label}</span><Icon size={15} aria-hidden="true" /></div>
                <strong className="metric-value">{value}</strong>
                <p className="metric-note">{note}</p>
                <Progress label={label + ', indicador de ejemplo'} value={indicator} tone={tone as Tone} />
              </article>
            ))}
          </div>
        </section>
        <Panel title="Secuencia de producción" icon={Workflow} tools={<span className="mono muted small">18 ÓRDENES</span>}>
          <ol className="pipeline">
            {phases.map(([count, name, description]) => (
              <li key={name} data-active={name === 'Mecanizado'}>
                <span className="stage-count">{count}</span><div><strong>{name}</strong><small>{description}</small></div>
              </li>
            ))}
          </ol>
        </Panel>
        <div className="columns">
          <Panel title="Órdenes prioritarias" icon={ClipboardList} tools={<Status>{visible.length} ejemplos</Status>}>
            <div className="panel-body">
              <nav className="tabs" aria-label="Filtrar órdenes prioritarias">
                {filters.map((item) => (
                  <Link className="tab" key={item.title} href={item.value ? '/inicio?filtro=' + item.value : '/inicio'}
                    scroll={false} aria-current={selected === item.value ? 'true' : undefined}>{item.title}</Link>
                ))}
              </nav>
            </div>
            <OrderCollection items={visible} />
            <div className="panel-body"><ButtonLink href="/produccion" variant="quiet" icon={ArrowRight}>Ver todas las órdenes</ButtonLink></div>
          </Panel>
          <Panel title="Incidencias de piso" icon={CalendarClock}>
            <div className="incident-stack">
              <Callout title="Torno CNC-02 · Herramental" icon={AlertTriangle}>
                <p>Revisar desgaste del inserto antes de reanudar el mecanizado de OP-1054.</p>
                <Link href="/produccion/OP-1054" className="text-link">Ver orden</Link>
              </Callout>
              <Callout title="Control CMM conforme" tone="good" icon={CheckCircle2}>
                <p>Se registró la conformidad dimensional del lote inspeccionado de OP-1052.</p>
                <Link href="/calidad/OP-1052" className="text-link">Ver inspección</Link>
              </Callout>
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}
