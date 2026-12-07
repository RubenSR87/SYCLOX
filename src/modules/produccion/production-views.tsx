import type { PermisoCodigo, ReporteMaterialPlantaRecord } from '@/server/db/types';
import {
  buildOperationalStageFlow,
  buildOrderFlowSteps,
  buildPlantMiniSteps,
} from '@/modules/flujo/workflow-config';
import { canOpenInternalPage } from '@/modules/identidad/workspace-access';
import { FlowStepper } from '@/ui/flow-stepper';
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  Download,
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
import type {
  AsignacionPlantaItem,
  AvanceVista,
  PredecesoraInfo,
} from './progress-service';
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
  canCreate,
  permisos = [],
}: {
  estado: string;
  prioridad: string;
  desde: string;
  hasta: string;
  items: OrdenListadoItem[];
  meta: PaginationMeta;
  canCreate: boolean;
  permisos?: readonly PermisoCodigo[];
}) {
  const entries = items.map(fromOrdenListadoItem);
  const totalPages = Math.max(1, Math.ceil(meta.total / meta.limite));
  const flow = permisos.length
    ? buildOperationalStageFlow({ activeStageId: 'planeamiento', permisos })
    : { steps: [], previous: null, next: null };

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
        {canOpenInternalPage('/produccion/planta', permisos) && (
          <ButtonLink href="/produccion/planta" icon={Factory}>
            Trabajo en planta
          </ButtonLink>
        )}
        {canCreate && <ButtonLink href="/produccion/nueva-orden" icon={Plus} variant="primary">
          Nueva orden
        </ButtonLink>}
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo operativo HANEX"
          title="Planeamiento PCP en la secuencia"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}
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
                  <option value="pendiente_calidad">Calidad / Recepción</option>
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
  canSchedule,
  permisos = [],
}: {
  programacion: ProgramacionVista;
  canConfirmConflict: boolean;
  canSchedule: boolean;
  permisos?: readonly PermisoCodigo[];
}) {
  const orderFlow = buildOrderFlowSteps({
    numeroOrden: programacion.numeroOrden,
    activeStepId: 'programacion',
    permisos,
  });

  return (
    <>
      <PageHeading
        title="Programación de operaciones"
        eyebrow={programacion.numeroOrden}
        description={canSchedule ? 'Asigna secuencia, proceso, máquina, operario, fecha y turno.' : 'Consulta el plan de operaciones.'}
      >
        <ButtonLink href={'/produccion/' + programacion.numeroOrden} icon={ArrowLeft}>
          Volver a la orden
        </ButtonLink>
      </PageHeading>
      <FlowStepper
        eyebrow={`Flujo de orden · ${programacion.numeroOrden}`}
        title="Secuencia operativa"
        steps={orderFlow.steps}
        previous={orderFlow.previous}
        next={orderFlow.next}
      />
      <Panel
        title="Plan de operaciones"
        icon={CalendarDays}
        tools={<Status>Versión {programacion.version}</Status>}
      >
        <div className="panel-body">
          {canSchedule ? <ScheduleFormClient
            programacion={programacion}
            canConfirmConflict={canConfirmConflict}
          /> : <ol>{programacion.operaciones.map((operation) => (
            <li key={operation.id}>{operation.procesoNombre} · {operation.maquinaNombre} · {operation.operarioNombre} · {operation.fecha}</li>
          ))}</ol>}
        </div>
      </Panel>
    </>
  );
}

export function PlantView({
  asignaciones,
  actorNombre,
  permisos,
}: {
  asignaciones: AsignacionPlantaItem[];
  actorNombre: string;
  permisos: PermisoCodigo[];
}) {
  const main = asignaciones[0];
  const percent = main && main.cantidadObjetivo > 0
    ? Math.round((main.completadas / main.cantidadObjetivo) * 100)
    : 0;
  const plantSteps = buildPlantMiniSteps({
    numeroOrden: main?.numeroOrden,
    operacionId: main?.operacionId,
    activeStepId: 'asignacion',
  });

  return (
    <>
      <PageHeading
        title={permisos.includes('produccion.supervision.leer') ? 'Supervisión de planta' : 'Trabajo asignado en planta'}
        description={`${actorNombre} · ${asignaciones.length === 1 ? '1 operación visible' : `${asignaciones.length} operaciones visibles`}`}
      >
        {canOpenInternalPage('/produccion', permisos) && (
          <ButtonLink href="/produccion" icon={ClipboardList}>
          Órdenes de fabricación
        </ButtonLink>
        )}
      </PageHeading>

      <FlowStepper
        eyebrow="Flujo de operario"
        title="Ejecución en planta"
        steps={plantSteps}
        compact
        showPrevNext={false}
      />

      {!main ? (
        <Panel title="Asignaciones del operario" icon={Factory}>
          <EmptyState title="Sin operaciones asignadas todavía">
            {permisos.includes('produccion.supervision.leer')
              ? 'No hay operaciones activas en las empresas de tu ámbito.'
              : 'Cuando Planeamiento PCP programe una operación a tu nombre, aparecerá aquí con su máquina, turno y acceso al cronómetro.'}
            {canOpenInternalPage('/catalogo', permisos) && (
              <div className="actions" style={{ marginTop: '12px' }}>
                <ButtonLink href="/catalogo" icon={Ruler} variant="secondary">
                  Ir a Catálogo y planos
                </ButtonLink>
              </div>
            )}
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
                {main.predecesora && main.disponibleParaRegistrar === 0 && main.saldo > 0 ? (
                  <p className="small muted">
                    <Status tone="warning">
                      Esperando Sec. {main.predecesora.secuencia} · {main.predecesora.procesoNombre}
                    </Status>{' '}
                    ({main.predecesora.operarioNombre}: {main.predecesora.completadas}/
                    {main.predecesora.cantidadObjetivo} uds.)
                  </p>
                ) : main.saldo === 0 ? (
                  <p className="small">
                    <Status tone="good">Operación completada</Status>
                  </p>
                ) : (
                  <p className="small">
                    <Status tone="accent">Lista para ejecutar · {main.disponibleParaRegistrar} uds. disponibles</Status>
                  </p>
                )}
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
                          {item.predecesora && item.disponibleParaRegistrar === 0 && item.saldo > 0
                            ? ` · Esperando Sec. ${item.predecesora.secuencia} (${item.predecesora.completadas}/${item.predecesora.cantidadObjetivo})`
                            : ''}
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
            <div className="panel-body">
              {main.preparacionId ? (
                <a
                  className="button button--secondary"
                  href={`/api/v1/produccion/preparaciones?documento=${encodeURIComponent(main.preparacionId)}&operacion=${encodeURIComponent(main.operacionId)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Download size={16} aria-hidden="true" />
                  Descargar revisión aprobada (PDF)
                </a>
              ) : main.planoArchivoId ? (
                <a
                  className="button button--secondary"
                  href={`/api/v1/archivos/${encodeURIComponent(main.planoArchivoId)}?operacionId=${encodeURIComponent(main.operacionId)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Download size={16} aria-hidden="true" />
                  Descargar plano vigente (PDF)
                </a>
              ) : (
                <p className="muted small">No hay un plano disponible para esta asignación.</p>
              )}
            </div>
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
  canReadOrder,
  canCreateEvents = true,
  canCreateProgress = true,
  permisos = [],
  initialOperacionId,
  actorId,
  materialBaseId,
  materiales = [],
  reportesMaterial = [],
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
    disponibleParaRegistrar?: number;
    predecesora?: PredecesoraInfo | null;
  }[];
  avances: AvanceVista[];
  maquinas: { id: string; nombre: string }[];
  canAdjust: boolean;
  canReadOrder: boolean;
  canCreateEvents?: boolean;
  canCreateProgress?: boolean;
  permisos?: readonly PermisoCodigo[];
  initialOperacionId?: string;
  actorId?: string;
  materialBaseId?: string | null;
  materiales?: { id: string; nombre: string }[];
  reportesMaterial?: ReporteMaterialPlantaRecord[];
}) {
  const orderFlow = canReadOrder
    ? buildOrderFlowSteps({
        numeroOrden: orden.numeroOrden,
        estadoOrden: orden.estado,
        activeStepId: 'avances',
        permisos,
        calidadLiberada: (orden.liberadas ?? 0) >= orden.cantidad && orden.cantidad > 0,
        recepcionCompletada: (orden.recibidas ?? 0) >= orden.cantidad && orden.cantidad > 0,
      })
    : null;
  const plantSteps = !canReadOrder
    ? buildPlantMiniSteps({
        numeroOrden: orden.numeroOrden,
        operacionId: initialOperacionId ?? operaciones[0]?.id,
        activeStepId: 'ejecucion',
      })
    : null;

  return (
    <>
      <PageHeading
        title="Avances de producción"
        eyebrow={orden.numeroOrden}
        description={canReadOrder
          ? `${orden.componenteNombre} · Saldo de orden: ${orden.saldo} / ${orden.cantidad} uds.`
          : orden.componenteNombre}
      >
        <ButtonLink href={canReadOrder ? '/produccion/' + orden.numeroOrden : '/produccion/planta'} icon={ArrowLeft}>
          {canReadOrder ? 'Volver a la orden' : 'Volver a Planta'}
        </ButtonLink>
      </PageHeading>
      {orderFlow ? (
        <FlowStepper
          eyebrow={`Flujo de orden · ${orden.numeroOrden}`}
          title="Secuencia operativa"
          steps={orderFlow.steps}
          previous={orderFlow.previous}
          next={orderFlow.next}
        />
      ) : (
        plantSteps && (
          <FlowStepper
            eyebrow={`Planta · ${orden.numeroOrden}`}
            title="Ejecución asignada"
            steps={plantSteps}
            compact
            showPrevNext={false}
          />
        )
      )}
      <ProgressFormClient
        operaciones={operaciones}
        maquinas={maquinas}
        avances={avances}
        canAdjust={canAdjust}
        canCreateEvents={canCreateEvents}
        canCreateProgress={canCreateProgress}
        initialOperacionId={initialOperacionId}
        actorId={actorId}
        materialBaseId={materialBaseId}
        materiales={materiales}
        reportesMaterial={reportesMaterial}
      />
    </>
  );
}
