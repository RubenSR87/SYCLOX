import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  Factory,
  ListChecks,
  Plus,
  Ruler,
  Timer,
} from 'lucide-react';
import {
  ButtonLink,
  DataCells,
  EmptyState,
  PageHeading,
  Panel,
  Progress,
  RowLink,
  Status,
} from '@/ui/primitives';
import type { PaginationMeta } from '@/server/http/response';
import type { OrdenListadoItem } from './orders-service';
import type { ProgramacionVista } from './schedule-service';
import type { AsignacionPlantaItem, AvanceVista } from './progress-service';
import { fromOrdenListadoItem, OrderCollection } from './order-collection';
import { ScheduleFormClient } from './schedule-form-client';
import { ProgressFormClient } from './progress-form-client';

export function ProductionView({
  estado,
  prioridad,
  desde,
  hasta,
  items,
  meta,
}: {
  estado: string;
  prioridad: string;
  desde: string;
  hasta: string;
  items: OrdenListadoItem[];
  meta: PaginationMeta;
}) {
  const entries = items.map(fromOrdenListadoItem);
  const totalPages = Math.max(1, Math.ceil(meta.total / meta.limite));

  function buildPageHref(nextPage: number) {
    const params = new URLSearchParams();
    if (estado) params.set('estado', estado);
    if (prioridad) params.set('prioridad', prioridad);
    if (desde) params.set('desde', desde);
    if (hasta) params.set('hasta', hasta);
    if (nextPage > 1) params.set('pagina', String(nextPage));
    const qs = params.toString();
    return qs ? `/produccion?${qs}` : '/produccion';
  }

  return (
    <>
      <PageHeading
        title="Órdenes de fabricación"
        description="Consulta prioridades, etapas y saldo de las órdenes."
      >
        <ButtonLink href="/produccion/planta" icon={Factory}>
          Trabajo en planta
        </ButtonLink>
        <ButtonLink href="/produccion/nueva-orden" icon={Plus} variant="primary">
          Nueva orden
        </ButtonLink>
      </PageHeading>
      <div className="stack">
        <Panel title="Filtros de órdenes" icon={ListChecks}>
          <div className="panel-body">
            <form action="/produccion" className="filter-form">
              <div className="field">
                <label htmlFor="estado-op">Estado</label>
                <select id="estado-op" name="estado" defaultValue={estado}>
                  <option value="">Todos</option>
                  <option value="pendiente">Pendiente</option>
                  <option value="programada">Programada</option>
                  <option value="en_produccion">En producción</option>
                  <option value="pendiente_calidad">Pendiente calidad</option>
                  <option value="entregada">Entregada</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="prioridad-op">Prioridad</label>
                <select id="prioridad-op" name="prioridad" defaultValue={prioridad}>
                  <option value="">Todas</option>
                  <option value="alta">Alta</option>
                  <option value="normal">Normal</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="desde-op">Desde</label>
                <input id="desde-op" name="desde" type="date" defaultValue={desde} />
              </div>
              <div className="field">
                <label htmlFor="hasta-op">Hasta</label>
                <input id="hasta-op" name="hasta" type="date" defaultValue={hasta} />
              </div>
              <button className="button button--dark" type="submit">
                Filtrar
              </button>
            </form>
          </div>
        </Panel>

        <Panel
          title="Listado de órdenes"
          icon={ClipboardList}
          tools={<Status>{meta.total} órdenes</Status>}
        >
          <OrderCollection items={entries} />
          {totalPages > 1 && (
            <div className="panel-body actions">
              <span className="small muted">
                Página {meta.pagina} de {totalPages}
              </span>
              {meta.pagina > 1 && (
                <ButtonLink href={buildPageHref(meta.pagina - 1)} variant="secondary">
                  Anterior
                </ButtonLink>
              )}
              {meta.pagina < totalPages && (
                <ButtonLink href={buildPageHref(meta.pagina + 1)} variant="secondary">
                  Siguiente
                </ButtonLink>
              )}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}

export function ScheduleView({
  programacion,
  canConfirmConflict,
}: {
  programacion: ProgramacionVista;
  canConfirmConflict: boolean;
}) {
  return (
    <>
      <PageHeading
        title="Programación de operaciones"
        eyebrow={programacion.numeroOrden}
        description="Asigna secuencia, proceso, máquina, operario, fecha y turno."
      >
        <ButtonLink href={'/produccion/' + programacion.numeroOrden} icon={ArrowLeft}>
          Volver a la orden
        </ButtonLink>
      </PageHeading>
      <Panel
        title="Plan de operaciones"
        icon={CalendarDays}
        tools={<Status>Versión {programacion.version}</Status>}
      >
        <div className="panel-body">
          <ScheduleFormClient
            programacion={programacion}
            canConfirmConflict={canConfirmConflict}
          />
        </div>
      </Panel>
    </>
  );
}

export function PlantView({
  asignaciones,
  actorNombre,
}: {
  asignaciones: AsignacionPlantaItem[];
  actorNombre: string;
}) {
  const main = asignaciones[0];
  const percent = main && main.cantidadObjetivo > 0
    ? Math.round((main.completadas / main.cantidadObjetivo) * 100)
    : 0;

  return (
    <>
      <PageHeading
        title="Trabajo asignado en planta"
        description={`${actorNombre} · ${asignaciones.length} operaciones asignadas`}
      >
        <ButtonLink href="/produccion" icon={ClipboardList}>
          Órdenes de fabricación
        </ButtonLink>
      </PageHeading>

      {!main ? (
        <Panel title="Asignaciones del operario" icon={Factory}>
          <EmptyState title="Sin operaciones asignadas">
            No tienes operaciones de producción asignadas en este momento.
          </EmptyState>
        </Panel>
      ) : (
        <div className="columns">
          <div className="stack">
            <Panel
              title="Operación prioritaria"
              icon={Factory}
              tools={
                <Status tone={main.prioridad === 'alta' ? 'accent' : 'neutral'}>
                  Prioridad {main.prioridad}
                </Status>
              }
            >
              <div className="panel-body stack">
                <span className="mono muted">
                  {main.numeroOrden} · {main.numeroParte}
                </span>
                <h2>{main.componenteNombre}</h2>
                <DataCells
                  items={[
                    { label: 'Operación', value: main.operacionNombre },
                    { label: 'Máquina', value: main.maquinaNombre },
                    { label: 'Tolerancia', value: main.toleranciaReferencia },
                  ]}
                />
              </div>
            </Panel>

            <Panel title="Lote en producción" icon={Timer} tools={<span className="mono">{percent}%</span>}>
              <div className="panel-body stack">
                <strong className="metric-value">
                  {main.completadas} / {main.cantidadObjetivo} <small>uds.</small>
                </strong>
                <Progress label="Piezas procesadas en la operación" value={percent} />
                <ButtonLink
                  href={
                    '/produccion/' +
                    main.numeroOrden +
                    '/avances?operacion=' +
                    encodeURIComponent(main.operacionId)
                  }
                  variant="primary"
                  icon={Plus}
                  className="plant-action"
                >
                  Registrar avance
                </ButtonLink>
              </div>
            </Panel>

            {asignaciones.length > 1 && (
              <Panel title="Todas tus asignaciones" icon={ClipboardList}>
                <ul className="records">
                  {asignaciones.map((item) => (
                    <li key={item.operacionId}>
                      <div className="record-copy">
                        <strong className="code">
                          {item.numeroOrden} · Sec. {item.secuencia}
                        </strong>
                        <p>
                          {item.operacionNombre} · {item.maquinaNombre} · Prioridad {item.prioridad} · Saldo {item.saldo} uds.
                        </p>
                      </div>
                      <RowLink
                        href={
                          '/produccion/' +
                          item.numeroOrden +
                          '/avances?operacion=' +
                          encodeURIComponent(item.operacionId)
                        }
                        label={'Registrar avance en ' + item.numeroOrden}
                      />
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>

          <Panel title="Referencias de trabajo" icon={Ruler}>
            <ul className="records">
              <li>
                <strong>Ficha y plano vigente</strong>
                <RowLink
                  href={'/catalogo/' + main.numeroParte + '?vista=documentos'}
                  label="Ver plano vigente"
                />
              </li>
              <li>
                <strong>Control de calidad</strong>
                <RowLink
                  href={'/calidad/' + main.numeroOrden}
                  label="Ver estado de calidad"
                />
              </li>
              <li>
                <strong>Consumos de la orden</strong>
                <RowLink
                  href={'/materiales/' + main.numeroOrden}
                  label="Ver consumos de la orden"
                />
              </li>
            </ul>
          </Panel>
        </div>
      )}
    </>
  );
}

export function ProgressView({
  orden,
  operaciones,
  avances,
  maquinas,
  canAdjust,
  initialOperacionId,
  actorId,
}: {
  orden: OrdenListadoItem;
  operaciones: {
    id: string;
    secuencia: number;
    procesoNombre: string;
    maquinaId: string;
    operarioId?: string;
    operarioNombre?: string;
    saldo: number;
    cantidadObjetivo: number;
  }[];
  avances: AvanceVista[];
  maquinas: { id: string; nombre: string }[];
  canAdjust: boolean;
  initialOperacionId?: string;
  actorId?: string;
}) {
  return (
    <>
      <PageHeading
        title="Avances de producción"
        eyebrow={orden.numeroOrden}
        description={`${orden.componenteNombre} · Saldo de orden: ${orden.saldo} / ${orden.cantidad} uds.`}
      >
        <ButtonLink href={'/produccion/' + orden.numeroOrden} icon={ArrowLeft}>
          Volver a la orden
        </ButtonLink>
      </PageHeading>
      <ProgressFormClient
        operaciones={operaciones}
        maquinas={maquinas}
        avances={avances}
        canAdjust={canAdjust}
        initialOperacionId={initialOperacionId}
        actorId={actorId}
      />
    </>
  );
}
