import Image from 'next/image';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Factory,
  Gauge,
  Plus,
  ShieldCheck,
  Workflow,
} from 'lucide-react';
import { fromOrdenListadoItem, OrderCollection } from '@/modules/produccion/order-collection';
import {
  ButtonLink,
  Callout,
  DataCells,
  EmptyState,
  PageHeading,
  Panel,
  Progress,
  Status,
  type Tone,
} from '@/ui/primitives';
import type { ResumenOperativo } from './dashboard-service';

export function Dashboard({
  resumen,
  actorNombre,
  executive = false,
}: {
  resumen: ResumenOperativo;
  actorNombre: string;
  executive?: boolean;
}) {
  const t = resumen.totalesPorEstado;
  const activeRatio = t.activas > 0 ? Math.round((t.en_produccion / t.activas) * 100) : 0;

  const metrics = [
    {
      label: 'Órdenes activas',
      value: String(t.activas).padStart(2, '0'),
      note: 'Órdenes abiertas en ámbito',
      indicator: t.activas > 0 ? 100 : 0,
      tone: 'neutral',
      icon: ClipboardList,
    },
    {
      label: 'En producción',
      value: String(t.en_produccion).padStart(2, '0'),
      note: t.activas > 0 ? `${activeRatio}% de las activas` : 'Sin órdenes activas',
      indicator: activeRatio,
      tone: 'good',
      icon: Factory,
    },
    {
      label: 'Pendientes',
      value: String(t.pendiente).padStart(2, '0'),
      note: 'Por programar en planta',
      indicator: t.activas > 0 ? Math.round((t.pendiente / t.activas) * 100) : 0,
      tone: t.pendiente > 0 ? 'warning' : 'neutral',
      icon: AlertTriangle,
    },
    {
      label: 'Componentes',
      value: String(t.totalComponentes).padStart(2, '0'),
      note: 'Catálogo técnico',
      indicator: t.totalComponentes > 0 ? 100 : 0,
      tone: 'neutral',
      icon: Boxes,
    },
    {
      label: 'Carga programada',
      value: `${t.cargaProgramadaPct}%`,
      note: 'Órdenes con ruta asignada',
      indicator: t.cargaProgramadaPct,
      tone: 'accent',
      icon: Gauge,
    },
    {
      label: 'Calidad abierta',
      value: String(t.inspeccionesPendientes).padStart(2, '0'),
      note: 'Observadas o no conformes',
      indicator: t.inspeccionesPendientes > 0 ? 50 : 0,
      tone: t.inspeccionesPendientes > 0 ? 'danger' : 'good',
      icon: ShieldCheck,
    },
  ] as const;

  const orderEntries = resumen.ordenesPrioritarias.map(fromOrdenListadoItem);
  const selectedTurnoName = resumen.filtros.turnoId
    ? resumen.turnosDisponibles.find((x) => x.id === resumen.filtros.turnoId)?.nombre ??
      resumen.filtros.turnoId
    : 'Todos los turnos';

  return (
    <>
      <PageHeading
        title={executive ? 'Dashboard ejecutivo' : 'Dashboard de producción'}
        description={`${actorNombre} · ${selectedTurnoName}`}
      >
        <ButtonLink href="/produccion/planta" icon={Factory}>
          Trabajo en planta
        </ButtonLink>
        <ButtonLink href="/produccion/nueva-orden" icon={Plus} variant="primary">
          Nueva orden
        </ButtonLink>
      </PageHeading>
      <div className="stack">
        <section className="image-banner">
          <Image
            src="/media/stitch/taller-escritorio.webp"
            alt=""
            fill
            sizes="(max-width: 980px) 100vw, 82vw"
            preload
          />
          <div>
            <p className="eyebrow">Centro de operaciones</p>
            <h2>Línea de mecanizado pesado</h2>
            <p>Tornos CNC y mandrinadoras · Taller central HANEX</p>
          </div>
          <div className="banner-meta">
            <span>Órdenes activas</span>
            <strong>{t.activas}</strong>
          </div>
        </section>

        <Panel title="Filtros operativos" icon={Gauge}>
          <div className="panel-body">
            <form action="/inicio" className="filter-form">
              <div className="field">
                <label htmlFor="dash-fecha">Fecha programada</label>
                <input
                  id="dash-fecha"
                  name="fecha"
                  type="date"
                  defaultValue={resumen.filtros.fecha ?? ''}
                />
              </div>
              <div className="field">
                <label htmlFor="dash-turno">Turno</label>
                <select id="dash-turno" name="turnoId" defaultValue={resumen.filtros.turnoId ?? ''}>
                  <option value="">Todos los turnos</option>
                  {resumen.turnosDisponibles.map((turno) => (
                    <option key={turno.id} value={turno.id}>
                      {turno.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="dash-prioridad">Prioridad</label>
                <select
                  id="dash-prioridad"
                  name="prioridad"
                  defaultValue={resumen.filtros.prioridad ?? ''}
                >
                  <option value="">Todas</option>
                  <option value="alta">Alta</option>
                  <option value="normal">Normal</option>
                </select>
              </div>
              <button className="button button--dark" type="submit">
                Aplicar filtros
              </button>
            </form>
          </div>
        </Panel>

        <section aria-labelledby="matriz">
          <div className="section-heading">
            <h2 id="matriz">Matriz de planta</h2>
            <span className="mono muted small">{selectedTurnoName.toUpperCase()}</span>
          </div>
          <div className="metric-grid">
            {metrics.map(({ label, value, note, indicator, tone, icon: Icon }) => (
              <article className={'metric metric--' + tone} key={label}>
                <div className="metric-head">
                  <span className="metric-label">{label}</span>
                  <Icon size={15} aria-hidden="true" />
                </div>
                <strong className="metric-value">{value}</strong>
                <p className="metric-note">{note}</p>
                <Progress label={label} value={indicator} tone={tone as Tone} />
              </article>
            ))}
          </div>
        </section>

        <Panel
          title="Balance transversal de piezas (HU19)"
          icon={Workflow}
          tools={
            <ButtonLink
              href={
                resumen.ordenesPrioritarias[0]
                  ? '/produccion/recorrido?orden=' +
                    encodeURIComponent(resumen.ordenesPrioritarias[0].numeroOrden)
                  : '/produccion/recorrido'
              }
              variant="quiet"
            >
              Ver recorrido de producción
            </ButtonLink>
          }
        >
          <div className="panel-body">
            <DataCells
              items={[
                { label: 'Objetivo total', value: `${resumen.piezasResumen.objetivo} uds.` },
                { label: 'Procesadas (última op.)', value: `${resumen.piezasResumen.procesadas} uds.` },
                { label: 'Conformes', value: `${resumen.piezasResumen.conformes} uds.` },
                { label: 'Liberadas', value: `${resumen.piezasResumen.liberadas} uds.` },
                { label: 'Recibidas', value: `${resumen.piezasResumen.recibidas} uds.` },
                { label: 'Entregadas', value: `${resumen.piezasResumen.entregadas} uds.` },
              ]}
            />
          </div>
        </Panel>

        <Panel
          title="Secuencia de producción"
          icon={Workflow}
          tools={<span className="mono muted small">{t.activas} ACTIVAS</span>}
        >
          <ol className="pipeline">
            {resumen.etapas.map((etapa) => (
              <li key={etapa.id} data-active={etapa.activa}>
                <span className="stage-count">{etapa.cantidad}</span>
                <div>
                  <strong>{etapa.nombre}</strong>
                  <small>{etapa.detalle}</small>
                </div>
              </li>
            ))}
          </ol>
        </Panel>

        <div className="columns">
          <Panel
            title="Órdenes prioritarias"
            icon={ClipboardList}
            tools={<Status>{orderEntries.length} visibles</Status>}
          >
            <OrderCollection items={orderEntries} />
            <div className="panel-body">
              <ButtonLink href="/produccion" variant="quiet" icon={ArrowRight}>
                Ver todas las órdenes
              </ButtonLink>
            </div>
          </Panel>

          <Panel title="Eventos recientes de planta" icon={CalendarClock}>
            {resumen.eventos.length ? (
              <div className="incident-stack">
                {resumen.eventos.map((ev) => (
                  <Callout
                    key={ev.id}
                    title={ev.titulo}
                    tone={ev.tono}
                    icon={ev.tono === 'good' ? CheckCircle2 : AlertTriangle}
                  >
                    <p>{ev.descripcion}</p>
                    <Link href={ev.enlace} className="text-link">
                      {ev.etiquetaEnlace}
                    </Link>
                  </Callout>
                ))}
              </div>
            ) : (
              <EmptyState title="Sin eventos en este filtro">
                No existen registros de avance para la fecha o turno seleccionado.
              </EmptyState>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
