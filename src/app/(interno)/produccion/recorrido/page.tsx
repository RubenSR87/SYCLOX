import {
  ArrowRight,
  CalendarClock,
  Check,
  Cpu,
  FileSpreadsheet,
  Gauge,
  PackageCheck,
  Route,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { Metadata } from 'next';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import {
  estadoOrdenOperativoLabel,
  findOrdenByIdOrNumero,
  listarOrdenes,
} from '@/modules/produccion/orders-service';
import {
  consultarRecorridoSintetico,
  proyectarRecorridoOrden,
  type EstadoEjecucionRecorrido,
  type EtapaRecorrido,
} from '@/modules/produccion/recorrido-sintetico';
import { readState } from '@/server/db/storage';
import {
  ButtonLink,
  DataCells,
  EmptyState,
  PageHeading,
  Panel,
  Progress,
  Status,
  type Tone,
} from '@/ui/primitives';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Recorrido de producción' };

function operationBadge(estado: EstadoEjecucionRecorrido): { label: string; tone: Tone } {
  switch (estado) {
    case 'completada':
      return { label: 'Completada', tone: 'good' };
    case 'en_curso':
      return { label: 'En curso', tone: 'accent' };
    case 'pausada':
      return { label: 'Pausada', tone: 'warning' };
    case 'por_iniciar':
      return { label: 'Por iniciar', tone: 'neutral' };
  }
}

function macroStageStatus(
  etapaActual: EtapaRecorrido,
  stageIndex: number,
): 'done' | 'current' | 'upcoming' {
  const rankMap: Record<EtapaRecorrido, number> = {
    sin_programar: 0,
    fabricacion: 1,
    calidad: 2,
    recepcion: 3,
    entregada: 4,
  };
  const currentRank = rankMap[etapaActual];
  if (stageIndex < currentRank) return 'done';
  if (stageIndex === currentRank) return 'current';
  return 'upcoming';
}

export default async function RecorridoPage({
  searchParams,
}: {
  searchParams: Promise<{ orden?: string }>;
}) {
  const actor = await requireInternalPageAccess('/produccion/recorrido');
  const [{ orden: rawOrden }, visibles] = await Promise.all([
    searchParams,
    listarOrdenes(actor, {}, { pagina: 1, limite: 50 }),
  ]);

  const requestedKey = rawOrden?.trim() || '';
  const selectedOrderItem =
    requestedKey && requestedKey !== 'sintetico'
      ? visibles.items.find(
          (item) =>
            item.id === requestedKey ||
            item.numeroOrden.toUpperCase() === requestedKey.toUpperCase(),
        )
      : undefined;

  let recorrido:
    | ReturnType<typeof consultarRecorridoSintetico>
    | ReturnType<typeof proyectarRecorridoOrden> = consultarRecorridoSintetico();

  if (selectedOrderItem) {
    const db = await readState();
    const record = findOrdenByIdOrNumero(db, selectedOrderItem.id);
    if (record) {
      recorrido = proyectarRecorridoOrden(db, record);
    }
  }

  const selectValue = recorrido.esSintetico ? 'sintetico' : recorrido.orden;
  const canReadOperations =
    recorrido.esSintetico || hasPermission(actor, 'produccion.programacion.leer');
  const canReadTimes =
    recorrido.esSintetico ||
    (hasPermission(actor, 'produccion.avances.leer') &&
      (hasPermission(actor, 'produccion.supervision.leer') ||
        hasPermission(actor, 'produccion.programar') ||
        hasPermission(actor, 'produccion.avances.ajustar')));
  const canReadQuality =
    recorrido.esSintetico || hasPermission(actor, 'calidad.inspecciones.leer');
  const canReadReceipts =
    recorrido.esSintetico || hasPermission(actor, 'produccion.recepciones.leer');

  const macroStages = [
    { key: 'prog', idx: 0, label: '01 · Programación' },
    { key: 'fab', idx: 1, label: '02 · Fabricación en planta' },
    { key: 'cal', idx: 2, label: '03 · Control de calidad' },
    { key: 'rec', idx: 3, label: '04 · Recepción y entrega' },
  ];

  const cantidadesItems = [
    { label: 'Objetivo', value: recorrido.objetivo },
    { label: 'Procesadas en la operación final', value: recorrido.procesadas },
    ...(canReadQuality
      ? [
          { label: 'Conformes', value: recorrido.conformes },
          { label: 'Liberadas', value: recorrido.liberadas },
        ]
      : []),
    ...(canReadReceipts
      ? [{ label: 'Recibidas internamente', value: recorrido.recibidas }]
      : []),
    {
      label: 'Entrega al cliente',
      value:
        !recorrido.esSintetico && recorrido.estado === 'entregada'
          ? 'Entregada'
          : 'Pendiente / fase posterior',
    },
  ];

  return (
    <div className="panel-stack">
      <PageHeading
        eyebrow={
          recorrido.esSintetico
            ? 'Demostración de solo lectura'
            : `Orden activa · ${recorrido.orden}`
        }
        title="Recorrido de producción"
        description={`Referencia aceptada ${recorrido.referencia} · Orden ${recorrido.orden} · Componente ${recorrido.componente}`}
      >
        {!recorrido.esSintetico && (
          <ButtonLink href={'/produccion/' + encodeURIComponent(recorrido.orden)} variant="primary">
            Abrir {recorrido.orden}
          </ButtonLink>
        )}
        <ButtonLink href="/produccion">Ver órdenes</ButtonLink>
      </PageHeading>

      <Panel title="Seleccionar orden o caso de referencia" icon={Route}>
        <div className="panel-body">
          <form method="get" className="filter-form">
            <div className="field">
              <label htmlFor="recorrido-orden">Orden a inspeccionar</label>
              <select id="recorrido-orden" name="orden" defaultValue={selectValue}>
                <option value="sintetico">
                  Caso sintético de demostración (OF-DEMO-A1 · PED-DEMO-A1)
                </option>
                {visibles.items.map((item) => (
                  <option key={item.id} value={item.numeroOrden}>
                    {item.numeroOrden} · {item.numeroParte} · {item.referenciaPedido} (
                    {estadoOrdenOperativoLabel(item).label})
                  </option>
                ))}
              </select>
            </div>
            <div className="actions">
              <button type="submit" className="button button--primary">
                Ver recorrido
              </button>
            </div>
          </form>
        </div>
      </Panel>

      <Panel
        title="Ubicación actual de la hoja viajera"
        icon={FileSpreadsheet}
        tools={
          <Status tone="accent">
            Solo lectura
          </Status>
        }
      >
        <div className="panel-body stack">
          <div className="route-banner">
            <div>
              <span className="route-banner-eyebrow">
                Posición en la ruta · {recorrido.orden}
              </span>
              <strong>
                {canReadOperations || recorrido.ubicacionActual.etapa !== 'fabricacion'
                  ? recorrido.ubicacionActual.titulo
                  : 'Orden en ejecución en planta'}
              </strong>
              <p className="route-banner-detail">
                {canReadOperations || recorrido.ubicacionActual.etapa !== 'fabricacion'
                  ? recorrido.ubicacionActual.detalle
                  : 'Consulta el resumen general de avance de la orden.'}
              </p>
            </div>
            {(() => {
              const recorridoStatus = recorrido.esSintetico
                ? { label: 'Caso demo cerrado', tone: 'good' as const }
                : estadoOrdenOperativoLabel({
                    estado: recorrido.estado,
                    cantidad: recorrido.objetivo,
                    liberadas: recorrido.liberadas,
                    recibidas: recorrido.recibidas,
                  });
              return <Status tone={recorridoStatus.tone}>{recorridoStatus.label}</Status>;
            })()}
          </div>

          <div className="route-stage-bar" role="list" aria-label="Macroetapas de la orden">
            {macroStages.map((stage) => {
              const st = macroStageStatus(recorrido.ubicacionActual.etapa, stage.idx);
              return (
                <div key={stage.key} className="route-stage-pill" data-status={st} role="listitem">
                  {st === 'done' ? (
                    <Check size={15} aria-hidden="true" />
                  ) : st === 'current' ? (
                    <FileSpreadsheet size={15} aria-hidden="true" />
                  ) : (
                    <span className="mono small">·</span>
                  )}
                  <strong>{stage.label}</strong>
                </div>
              );
            })}
          </div>
        </div>
      </Panel>

      <Panel title="Cantidades de la orden" icon={Gauge}>
        <div className="panel-body">
          <DataCells items={cantidadesItems} />
        </div>
      </Panel>

      {canReadOperations && (
        <Panel
          title={canReadTimes ? 'Operaciones y tiempos' : 'Operaciones'}
          icon={Route}
          tools={<Status>{recorrido.operaciones.length} estación(es)</Status>}
        >
          {recorrido.operaciones.length ? (
            <div className="panel-body">
              <div className="route-flow">
                {recorrido.operaciones.map((operacion, idx) => {
                  const badge = operationBadge(operacion.estadoEjecucion);
                  const pct =
                    operacion.cantidadObjetivo > 0
                      ? Math.min(
                          100,
                          Math.round((operacion.procesadas / operacion.cantidadObjetivo) * 100),
                        )
                      : 0;
                  return (
                    <div key={operacion.id} className="route-step-wrap">
                      <article
                        className="route-step"
                        data-state={operacion.estadoEjecucion}
                        data-current={operacion.esActual ? 'true' : 'false'}
                      >
                        <div className="route-step-head">
                          <span className="route-step-num" aria-hidden="true">
                            {operacion.estadoEjecucion === 'completada' ? (
                              <Check size={14} />
                            ) : (
                              String(operacion.secuencia).padStart(2, '0')
                            )}
                          </span>
                          <Status tone={badge.tone}>{badge.label}</Status>
                        </div>

                        {operacion.esActual && (
                          <span className="route-traveler-badge">
                            <FileSpreadsheet size={13} aria-hidden="true" />
                            Ubicación actual · Hoja aquí
                          </span>
                        )}

                        <div>
                          <strong style={{ fontSize: '0.98rem' }}>{operacion.nombre}</strong>
                        </div>

                        <div className="route-meta">
                          <span>
                            <User size={13} aria-hidden="true" />
                            {operacion.responsable}
                          </span>
                          <span>
                            <Cpu size={13} aria-hidden="true" />
                            {operacion.maquina}
                          </span>
                          {(operacion.fecha || operacion.turnoNombre) && (
                            <span>
                              <CalendarClock size={13} aria-hidden="true" />
                              {[operacion.fecha, operacion.turnoNombre].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </div>

                        {canReadTimes && (
                          <div className="stack" style={{ gap: 6, marginTop: 2 }}>
                            <Progress
                              value={pct}
                              label={`Avance de ${operacion.nombre}`}
                              tone={
                                operacion.estadoEjecucion === 'completada'
                                  ? 'good'
                                  : operacion.estadoEjecucion === 'pausada'
                                    ? 'warning'
                                    : 'accent'
                              }
                            />
                            <span className="small muted">
                              <strong>
                                {operacion.procesadas} / {operacion.cantidadObjetivo} piezas
                              </strong>{' '}
                              · {operacion.tiempoEfectivoMin} min efectivos
                            </span>
                          </div>
                        )}
                      </article>

                      {idx < recorrido.operaciones.length - 1 && (
                        <ArrowRight
                          className="route-connector"
                          size={18}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="panel-body">
              <EmptyState title="Sin operaciones programadas">
                Esta orden aún no tiene operaciones registradas en su ruta de fabricación.
              </EmptyState>
            </div>
          )}
        </Panel>
      )}

      {canReadQuality && (
        <Panel
          title={canReadReceipts ? 'Calidad y recepción por lote' : 'Calidad por lote'}
          icon={canReadReceipts ? PackageCheck : ShieldCheck}
        >
          {recorrido.lotes.length ? (
            <div className="panel-body">
              <div className="lot-grid">
                {recorrido.lotes.map((lote) => {
                  const pctRec =
                    lote.liberadas > 0
                      ? Math.min(100, Math.round((lote.recibidas / lote.liberadas) * 100))
                      : 0;
                  return (
                    <article key={lote.codigo} className="lot-card">
                      <div className="route-step-head">
                        <strong className="code">{lote.codigo}</strong>
                        <Status tone={lote.resultado === 'conforme' ? 'good' : 'danger'}>
                          {lote.resultado === 'conforme' ? 'Conforme' : 'Recepción bloqueada'}
                        </Status>
                      </div>
                      <p className="small muted">
                        <strong>{lote.inspeccionadas}</strong> inspeccionadas
                        {canReadReceipts &&
                          ` · ${lote.recibidas} recibidas · ${lote.disponibles} disponibles para recibir`}
                      </p>
                      {canReadReceipts && lote.liberadas > 0 && (
                        <Progress
                          value={pctRec}
                          label={`Recepción de lote ${lote.codigo}`}
                          tone={lote.disponibles === 0 && lote.recibidas > 0 ? 'good' : 'accent'}
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="panel-body">
              <EmptyState title="Sin inspecciones de lote">
                Aún no se han registrado inspecciones de calidad para esta orden.
              </EmptyState>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
