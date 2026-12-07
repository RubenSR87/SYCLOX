'use client';

import { useRouter } from 'next/navigation';
import { AlertTriangle, Factory, Package, Pause, Play, SquareCheck, Timer, Wrench } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { ReporteMaterialPlantaRecord } from '@/server/db/types';
import { LabelWithHint } from '@/ui/field-hint';
import { Callout, Status, type Tone } from '@/ui/primitives';
import {
  computeEffectiveSeconds,
  createHttpExecutionPort,
  type EstadoOperacion,
  type EventoOperacion,
  type TipoEventoOperacion,
} from './execution-port';
import type { AvanceVista, PredecesoraInfo } from './progress-service';

function clockTone(estado: EstadoOperacion): { label: string; tone: Tone } {
  switch (estado) {
    case 'pendiente':
      return { label: 'Pendiente de inicio', tone: 'neutral' };
    case 'en_curso':
      return { label: 'En curso', tone: 'accent' };
    case 'pausada':
      return { label: 'Pausada', tone: 'warning' };
    case 'finalizada':
      return { label: 'Finalizada', tone: 'good' };
  }
}

function formatElapsedClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function ProgressFormClient({
  operaciones,
  maquinas,
  avances,
  canAdjust,
  canCreateEvents = true,
  canCreateProgress = true,
  initialOperacionId,
  actorId,
  materialBaseId = null,
  materiales = [],
  reportesMaterial = [],
}: {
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
  maquinas: { id: string; nombre: string }[];
  avances: AvanceVista[];
  canAdjust: boolean;
  canCreateEvents?: boolean;
  canCreateProgress?: boolean;
  initialOperacionId?: string;
  actorId?: string;
  materialBaseId?: string | null;
  materiales?: { id: string; nombre: string }[];
  reportesMaterial?: ReporteMaterialPlantaRecord[];
}) {
  const router = useRouter();
  const resolvedInitialOp =
    (initialOperacionId ? operaciones.find((o) => o.id === initialOperacionId) : undefined) ??
    operaciones.find((o) => o.saldo > 0) ??
    operaciones[0];
  const [operacionId, setOperacionId] = useState(resolvedInitialOp?.id ?? '');
  const selectedOp = operaciones.find((o) => o.id === operacionId) ?? operaciones[0];

  const executionPort = useMemo(() => createHttpExecutionPort(), []);

  const [clockState, setClockState] = useState<EstadoOperacion>('pendiente');
  const [clockVersion, setClockVersion] = useState(1);
  const [effectiveMin, setEffectiveMin] = useState(0);
  const [clockEventos, setClockEventos] = useState<EventoOperacion[]>([]);
  const [saldoOverrides, setSaldoOverrides] = useState<
    Record<string, { propSaldo: number; nextSaldo: number }>
  >({});
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [clockError, setClockError] = useState<string | null>(null);
  const [clockFeedback, setClockFeedback] = useState<string | null>(null);

  function resolveSaldo(op: { id: string; saldo: number }): number {
    const ov = saldoOverrides[op.id];
    return ov && ov.propSaldo === op.saldo ? ov.nextSaldo : op.saldo;
  }

  useEffect(() => {
    if (!operacionId) return;
    let active = true;
    void executionPort.listarEventos(operacionId).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setClockError(result.detail);
        return;
      }
      setClockError(null);
      setClockState(result.data.estado);
      setClockVersion(result.data.version);
      setEffectiveMin(result.data.tiempoEfectivoMin);
      setClockEventos(result.data.eventos);
      setNowMs(Date.now());
    }).catch(() => undefined);
    return () => { active = false; };
  }, [executionPort, operacionId]);

  useEffect(() => {
    if (clockState !== 'en_curso') return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [clockState]);

  const liveSeconds =
    clockEventos.length > 0 && nowMs !== null
      ? computeEffectiveSeconds(clockEventos, nowMs)
      : effectiveMin * 60;
  const isAssignedToAnotherOperator =
    Boolean(actorId && selectedOp?.operarioId && selectedOp.operarioId !== actorId);
  const currentSaldo = selectedOp ? resolveSaldo(selectedOp) : 0;
  const availableFromPrev = selectedOp
    ? selectedOp.predecesora
      ? Math.min(
          currentSaldo,
          Math.max(
            0,
            selectedOp.predecesora.completadas - (selectedOp.cantidadObjetivo - currentSaldo),
          ),
        )
      : currentSaldo
    : 0;
  const waitingPrev = Boolean(
    selectedOp?.predecesora && currentSaldo > 0 && availableFromPrev === 0,
  );
  const blockedByPause = clockState === 'pausada';
  const blockedByFinalized = clockState === 'finalizada' || (Boolean(selectedOp) && currentSaldo === 0);

  const [maquinaId, setMaquinaId] = useState(selectedOp?.maquinaId ?? maquinas[0]?.id ?? '');
  const [cantidad, setCantidad] = useState('1');
  const [nota, setNota] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const [adjustingAvanceId, setAdjustingAvanceId] = useState<string | null>(null);
  const [adjustCantidad, setAdjustCantidad] = useState('');
  const [adjustMotivo, setAdjustMotivo] = useState('');
  const adjustKeyRef = useRef<string | null>(null);

  const [matId, setMatId] = useState(materialBaseId ?? materiales[0]?.id ?? 'mat-bronce-660');
  const [matUnidad, setMatUnidad] = useState<'kg' | 'm' | 'unidad'>('kg');
  const [matCantidad, setMatCantidad] = useState('1.000');
  const [matNota, setMatNota] = useState('');
  const [matBusy, setMatBusy] = useState(false);
  const [matError, setMatError] = useState<string | null>(null);
  const [matFeedback, setMatFeedback] = useState<string | null>(null);
  const [addedReportes, setAddedReportes] = useState<ReporteMaterialPlantaRecord[]>([]);
  const matIdemRef = useRef<string | null>(null);
  const reportesVisible = [
    ...addedReportes.filter((a) => !reportesMaterial.some((r) => r.id === a.id)),
    ...reportesMaterial,
  ];

  async function handleClockEvent(tipo: TipoEventoOperacion) {
    if (!operacionId) return;
    setSubmitting(true);
    setClockError(null);
    setErrorMessage(null);
    setClockFeedback(null);

    const key = crypto.randomUUID();
    const result = await executionPort.registrarEvento(
      operacionId,
      { tipo, versionEsperada: clockVersion },
      key,
    );
    setSubmitting(false);

    if (!result.ok) {
      setClockError(result.detail);
      return;
    }

    setClockState(result.data.estado);
    setClockVersion(result.data.version);
    setEffectiveMin(result.data.tiempoEfectivoMin);
    setClockEventos((prev) => [...prev, result.data.evento]);
    setNowMs(Date.now());
    const eventLabelMap: Record<typeof tipo, string> = {
      inicio: 'Inicio',
      pausa: 'Pausa',
      reanudacion: 'Reanudación',
      finalizacion: 'Finalización',
    };
    setClockFeedback(
      `Evento "${eventLabelMap[tipo]}" registrado. Tiempo efectivo acumulado (sin pausas): ${result.data.tiempoEfectivoMin} min.`,
    );
    router.refresh();
  }

  async function handleSubmitProgress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!operacionId) return;

    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    const result = await executionPort.registrarAvance(
      operacionId,
      {
        maquinaId,
        cantidad: Number(cantidad),
        duracionMin: Math.max(1, effectiveMin || 1),
        fechaEjecucion: new Date().toISOString(),
        nota: nota.trim() || null,
      },
      idempotencyKeyRef.current,
    );

    setSubmitting(false);
    if (!result.ok) {
      setErrorMessage(result.detail);
      return;
    }

    idempotencyKeyRef.current = null;
    if (selectedOp) {
      setSaldoOverrides((prev) => ({
        ...prev,
        [selectedOp.id]: {
          propSaldo: selectedOp.saldo,
          nextSaldo: result.data.saldoOperacion,
        },
      }));
    }
    setSuccessMessage(
      result.data.saldoOperacion === 0
        ? 'Todas las piezas quedaron registradas (saldo 0 uds.). Ya puedes pulsar "Finalizar" en el cronómetro para cerrar esta operación.'
        : `Avance de piezas registrado. Saldo pendiente en la operación: ${result.data.saldoOperacion} uds. (Finalizar se habilitará al llegar a 0).`,
    );
    router.refresh();
  }

  async function handleAdjustSubmit(avance: AvanceVista) {
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!adjustKeyRef.current) {
      adjustKeyRef.current = crypto.randomUUID();
    }

    const result = await executionPort.ajustarAvance(
      avance.id,
      {
        cantidad: Number(adjustCantidad),
        motivo: adjustMotivo,
        versionEsperada: avance.version,
      },
      adjustKeyRef.current,
    );

    setSubmitting(false);
    if (!result.ok) {
      setErrorMessage(result.detail);
      return;
    }

    adjustKeyRef.current = null;
    setAdjustingAvanceId(null);
    setAdjustMotivo('');
    setSuccessMessage('Ajuste auditado guardado conservando el valor original.');
    router.refresh();
  }

  async function handleReportMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetOpId = selectedOp?.id ?? operacionId;
    if (!targetOpId) return;
    setMatBusy(true);
    setMatError(null);
    setMatFeedback(null);
    if (!matIdemRef.current) matIdemRef.current = crypto.randomUUID();

    try {
      const normalizedQty = matCantidad.trim().replace(/^(\d+),(\d{1,3})$/, '$1.$2');
      const response = await fetch(
        `/api/v1/operaciones/${encodeURIComponent(targetOpId)}/materiales-reportados`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': matIdemRef.current,
          },
          body: JSON.stringify({
            materialId: matId,
            unidad: matUnidad,
            cantidad: normalizedQty,
            nota: matNota.trim() || null,
          }),
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        data?: ReporteMaterialPlantaRecord;
        detail?: string;
      } | null;

      if (!response.ok || !payload?.data) {
        setMatError(payload?.detail ?? 'No se pudo enviar el reporte de material.');
        return;
      }

      matIdemRef.current = null;
      setAddedReportes((prev) => [payload.data!, ...prev]);
      setMatNota('');
      setMatFeedback(
        `Reporte enviado a Logística (${payload.data.cantidad} ${payload.data.unidad} de ${payload.data.materialNombre}).`,
      );
      router.refresh();
    } catch {
      setMatError('Error de red al enviar el reporte de material.');
    } finally {
      setMatBusy(false);
    }
  }

  const clockBadge = clockTone(clockState);

  return (
    <div className="panel-stack">
      <div className="columns">
      <div className="stack">
        <div className="panel">
          <div className="panel-heading">
            <h2>
              <Timer size={17} aria-hidden="true" />
              Cronómetro de operación
            </h2>
            <Status tone={clockBadge.tone}>{clockBadge.label}</Status>
          </div>
          <div className="panel-body stack">
            <p className="small muted">
              Los eventos de inicio, pausa, reanudación y fin registran tiempo efectivo por separado del conteo de piezas.
            </p>
            {selectedOp && (
              <p className="small muted">
                Operación activa: <strong className="code">Sec. {selectedOp.secuencia} · {selectedOp.procesoNombre}</strong>
                {selectedOp.operarioNombre ? ` · Asignada a ${selectedOp.operarioNombre}` : ''}
              </p>
            )}
            {isAssignedToAnotherOperator && (
              <p className="small muted">
                Solo el operario asignado ({selectedOp?.operarioNombre ?? selectedOp?.operarioId}) puede iniciar, pausar o finalizar este cronómetro.
              </p>
            )}
            <div className="actions">
              <strong className="mono">
                Cronómetro: {formatElapsedClock(liveSeconds)} ({effectiveMin} min efectivos)
              </strong>
            </div>
            {canCreateEvents && !isAssignedToAnotherOperator ? (
              <div className="actions">
                <button
                  type="button"
                  className="button button--primary"
                  disabled={submitting || !operacionId || clockState !== 'pendiente' || waitingPrev}
                  onClick={() => void handleClockEvent('inicio')}
                >
                  <Play size={16} aria-hidden="true" />
                  Iniciar
                </button>
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={submitting || !operacionId || clockState !== 'en_curso'}
                  onClick={() => void handleClockEvent('pausa')}
                >
                  <Pause size={16} aria-hidden="true" />
                  Pausar
                </button>
                <button
                  type="button"
                  className="button button--secondary"
                  disabled={submitting || !operacionId || clockState !== 'pausada' || waitingPrev}
                  onClick={() => void handleClockEvent('reanudacion')}
                >
                  <Play size={16} aria-hidden="true" />
                  Reanudar
                </button>
                <button
                  type="button"
                  className="button button--dark"
                  disabled={
                    submitting ||
                    !operacionId ||
                    (clockState !== 'en_curso' && clockState !== 'pausada') ||
                    currentSaldo > 0
                  }
                  onClick={() => void handleClockEvent('finalizacion')}
                >
                  <SquareCheck size={16} aria-hidden="true" />
                  Finalizar
                </button>
              </div>
            ) : (
              <p className="small muted">
                Modo supervisión / consulta: solo el operario titular asignado puede accionar eventos del reloj.
              </p>
            )}
            {canCreateEvents && !isAssignedToAnotherOperator && selectedOp && (
              <p className="small muted">
                {clockState === 'finalizada' ? (
                  <>Operación cerrada: el cronómetro está finalizado y la orden puede continuar.</>
                ) : waitingPrev && selectedOp.predecesora ? (
                  <>
                    En espera secuencial: <strong>Sec. {selectedOp.predecesora.secuencia} · {selectedOp.predecesora.procesoNombre}</strong> aún no registra piezas para iniciar esta estación.
                  </>
                ) : clockState === 'pendiente' ? (
                  <>Pulsa <strong>Iniciar</strong> cuando comiences el trabajo en máquina para contar el tiempo efectivo.</>
                ) : currentSaldo === 0 ? (
                  <>El saldo pendiente ya es <strong>0 uds.</strong> Pulsa <strong>Finalizar</strong> arriba para cerrar esta operación.</>
                ) : clockState === 'pausada' ? (
                  <>
                    Cronómetro en pausa ({currentSaldo === 1 ? '1 ud. pendiente' : `${currentSaldo} uds. pendientes`}). Pulsa <strong>Reanudar</strong> para seguir registrando piezas.
                  </>
                ) : (
                  <>
                    Cronómetro activo. Registra {currentSaldo === 1 ? 'la' : 'las'}{' '}
                    <strong>
                      {currentSaldo === 1 ? '1 pieza pendiente' : `${currentSaldo} piezas pendientes`}
                    </strong>{' '}
                    en el panel inferior; al llegar a 0 se habilitará <strong>Finalizar</strong>.
                  </>
                )}
              </p>
            )}
            <div className="clock-guide">
              <strong>¿Cómo funcionan los controles del cronómetro?</strong>
              <ul>
                <li><strong>Iniciar / Reanudar:</strong> mide el tiempo efectivo en máquina (requiere que la operación anterior tenga avance).</li>
                <li><strong>Pausar:</strong> detiene temporalmente el conteo (refrigerio o cambio de turno); mientras está en pausa no registra piezas.</li>
                <li><strong>Finalizar:</strong> cierra definitivamente la operación; se habilita cuando el saldo pendiente llega a <strong>0 piezas</strong>.</li>
              </ul>
            </div>
            {clockError && (
              <p className="access-error" role="alert">
                {clockError}
              </p>
            )}
            {clockFeedback && (
              <p className="form-feedback" role="status">
                {clockFeedback}
              </p>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <h2>
              <Factory size={17} aria-hidden="true" />
              Registrar piezas procesadas
            </h2>
          </div>
          <div className="panel-body">
            {operaciones.length === 0 ? (
              <p className="muted">
                Esta orden aún no tiene operaciones programadas. Programa primero las operaciones para registrar avances.
              </p>
            ) : (
              <form
                className="stack"
                method="post"
                onSubmit={handleSubmitProgress}
                onChange={() => {
                  idempotencyKeyRef.current = null;
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
              >
                {waitingPrev && selectedOp?.predecesora ? (
                  <Callout
                    tone="warning"
                    icon={AlertTriangle}
                    title={`En espera de Sec. ${selectedOp.predecesora.secuencia} · ${selectedOp.predecesora.procesoNombre}`}
                  >
                    La operación anterior ({selectedOp.predecesora.operarioNombre}) lleva{' '}
                    <strong>
                      {selectedOp.predecesora.completadas} de{' '}
                      {selectedOp.predecesora.cantidadObjetivo} pieza(s)
                    </strong>{' '}
                    procesadas. Cuando esa estación registre avance podrás ingresar piezas aquí y luego finalizar el cronómetro.
                  </Callout>
                ) : blockedByPause ? (
                  <Callout
                    tone="warning"
                    icon={AlertTriangle}
                    title="Cronómetro en pausa"
                  >
                    Mientras la operación esté pausada no puedes registrar piezas. Pulsa <strong>Reanudar</strong> en el panel del cronómetro (o <strong>Finalizar</strong> si el saldo ya está en 0).
                  </Callout>
                ) : currentSaldo === 0 && clockState !== 'finalizada' ? (
                  <Callout
                    tone="good"
                    icon={SquareCheck}
                    title="Piezas completadas (saldo 0)"
                  >
                    Ya registraste todas las piezas de esta estación. Pulsa <strong>Finalizar</strong> en el cronómetro para cerrar la operación.
                  </Callout>
                ) : null}
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="av-op">Operación asignada</label>
                    <select
                      id="av-op"
                      value={operacionId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setOperacionId(nextId);
                        matIdemRef.current = null;
                        setMatError(null);
                        setMatFeedback(null);
                        const found = operaciones.find((o) => o.id === nextId);
                        if (found) setMaquinaId(found.maquinaId);
                      }}
                    >
                      {operaciones.map((op) => {
                        const s = resolveSaldo(op);
                        return (
                          <option key={op.id} value={op.id}>
                            Sec. {op.secuencia} · {op.procesoNombre} (Saldo: {s})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="av-maq">Máquina utilizada</label>
                    <select
                      id="av-maq"
                      value={maquinaId}
                      onChange={(e) => setMaquinaId(e.target.value)}
                    >
                      {maquinas.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field field--wide">
                    <LabelWithHint
                      htmlFor="av-cant"
                      label="Cantidad procesada (piezas)"
                      hint="Descuenta el saldo pendiente de esta estación. Al llegar a saldo 0 se habilita Finalizar en el cronómetro."
                    />
                    <input
                      id="av-cant"
                      type="number"
                      min={1}
                      required
                      value={cantidad}
                      onChange={(e) => setCantidad(e.target.value)}
                    />
                    {selectedOp && (
                      <small className="muted">
                        Saldo actual de la operación: {currentSaldo} uds.
                        {selectedOp.predecesora
                          ? ` · Disponibles desde Sec. ${selectedOp.predecesora.secuencia} (${selectedOp.predecesora.procesoNombre}): ${availableFromPrev} uds.`
                          : ''}
                      </small>
                    )}
                  </div>
                  <div className="field field--wide">
                    <label htmlFor="av-nota">Observación</label>
                    <textarea
                      id="av-nota"
                      rows={2}
                      value={nota}
                      onChange={(e) => setNota(e.target.value)}
                    />
                  </div>
                </div>
                {errorMessage && (
                  <p className="access-error" role="alert">
                    {errorMessage}
                  </p>
                )}
                {successMessage && (
                  <p className="form-feedback" role="status">
                    {successMessage}
                  </p>
                )}
                {canCreateProgress && !isAssignedToAnotherOperator ? (
                  <>
                    <div className="actions">
                      <button
                        type="submit"
                        className="button button--primary"
                        disabled={submitting || waitingPrev || blockedByPause || blockedByFinalized}
                      >
                        <Factory size={17} aria-hidden="true" />
                        {submitting
                          ? 'Registrando...'
                          : waitingPrev && selectedOp?.predecesora
                            ? `Esperando piezas de Sec. ${selectedOp.predecesora.secuencia}`
                            : blockedByPause
                              ? 'Reanuda el cronómetro primero'
                              : currentSaldo === 0
                                ? 'Piezas completas (finaliza arriba)'
                                : 'Registrar piezas'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="muted small">
                    El registro de nuevas piezas solo está habilitado para el operario asignado. Puedes seleccionar operaciones arriba para consultar su saldo y cronómetro.
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <h2>
            <Wrench size={17} aria-hidden="true" />
            Historial y ajustes ({avances.length})
          </h2>
        </div>
        {avances.length === 0 ? (
          <div className="panel-body muted small">Aún no hay avances registrados en esta orden.</div>
        ) : (
          <ul className="records">
            {avances.map((av) => (
              <li key={av.id} style={{ display: 'grid', gap: '8px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '8px',
                    width: '100%',
                  }}
                >
                  <div className="record-copy">
                    <strong>
                      {av.maquinaNombre} · {av.operarioNombre}
                    </strong>
                    <p>
                      Original: {av.cantidad} uds. · Efectivo: {av.cantidadEfectiva} uds.
                    </p>
                    {av.ajustes.length > 0 && (
                      <p className="small muted">
                        Último ajuste: {av.ajustes[av.ajustes.length - 1].motivo}
                      </p>
                    )}
                  </div>
                  <div className="record-actions">
                    <Status tone="accent">{av.cantidadEfectiva} uds.</Status>
                    {canAdjust && (
                      <button
                        type="button"
                        className="button button--quiet"
                        onClick={() => {
                          adjustKeyRef.current = null;
                          setAdjustingAvanceId(adjustingAvanceId === av.id ? null : av.id);
                          setAdjustCantidad(String(av.cantidadEfectiva));
                        }}
                      >
                        Ajustar
                      </button>
                    )}
                  </div>
                </div>
                {adjustingAvanceId === av.id && (
                  <div className="form-grid" style={{ width: '100%' }}>
                    <div className="field">
                      <label htmlFor={`aj-cant-${av.id}`}>Cantidad corregida</label>
                      <input
                        id={`aj-cant-${av.id}`}
                        type="number"
                        min={0}
                        value={adjustCantidad}
                        onChange={(e) => setAdjustCantidad(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`aj-mot-${av.id}`}>Motivo</label>
                      <input
                        id={`aj-mot-${av.id}`}
                        value={adjustMotivo}
                        placeholder="Motivo de la corrección"
                        onChange={(e) => setAdjustMotivo(e.target.value)}
                      />
                    </div>
                    <div className="actions field--wide">
                      <button
                        type="button"
                        className="button button--dark"
                        disabled={submitting || !adjustMotivo.trim()}
                        onClick={() => void handleAdjustSubmit(av)}
                      >
                        Guardar ajuste
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      </div>

      {materiales.length > 0 && (
        <div className="panel">
          <div className="panel-heading">
            <h2>
              <Package size={17} aria-hidden="true" />
              Reportar material consumido a Logística (opcional)
            </h2>
            <Status>
              {reportesVisible.length === 1
                ? '1 reporte'
                : `${reportesVisible.length} reportes`}
            </Status>
          </div>
          <div className="panel-body stack">
            <p className="small muted">
              Informa el material retirado o consumido en la operación activa ({selectedOp ? `Sec. ${selectedOp.secuencia} · ${selectedOp.procesoNombre}` : 'seleccionada'}) para que Logística / Materiales (Elsi) lo confirme en la orden.
            </p>
            {canCreateProgress && !isAssignedToAnotherOperator && selectedOp && (
              <form
                className="stack"
                onSubmit={handleReportMaterial}
                onChange={() => {
                  matIdemRef.current = null;
                  setMatError(null);
                  setMatFeedback(null);
                }}
              >
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="pl-mat-id">Material usado</label>
                    <select
                      id="pl-mat-id"
                      value={matId}
                      onChange={(e) => setMatId(e.target.value)}
                    >
                      {materiales.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="pl-mat-uni">Unidad</label>
                    <select
                      id="pl-mat-uni"
                      value={matUnidad}
                      onChange={(e) => setMatUnidad(e.target.value as 'kg' | 'm' | 'unidad')}
                    >
                      <option value="kg">kg</option>
                      <option value="m">m</option>
                      <option value="unidad">unidad</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="pl-mat-cant">Cantidad estimada (decimal)</label>
                    <input
                      id="pl-mat-cant"
                      value={matCantidad}
                      placeholder="1.500"
                      required
                      onChange={(e) => setMatCantidad(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="pl-mat-nota">Detalle / retazo / barra</label>
                    <input
                      id="pl-mat-nota"
                      value={matNota}
                      placeholder="Ej. Barra 185 mm usada en desbaste"
                      maxLength={200}
                      onChange={(e) => setMatNota(e.target.value)}
                    />
                  </div>
                </div>
                {matError && (
                  <p className="access-error" role="alert">
                    {matError}
                  </p>
                )}
                {matFeedback && (
                  <p className="form-feedback" role="status">
                    {matFeedback}
                  </p>
                )}
                <div className="actions">
                  <button type="submit" className="button button--secondary" disabled={matBusy}>
                    <Package size={16} aria-hidden="true" />
                    {matBusy ? 'Enviando reporte...' : 'Enviar reporte a Materiales'}
                  </button>
                </div>
              </form>
            )}

            {reportesVisible.length > 0 && (
              <ul className="records">
                {reportesVisible.map((rep) => (
                  <li key={rep.id}>
                    <div className="record-copy">
                      <strong className="code">
                        Sec. {rep.secuencia} · {rep.procesoNombre} · {rep.cantidad} {rep.unidad}
                      </strong>
                      <p>
                        {rep.materialNombre}
                        {rep.nota ? ` · ${rep.nota}` : ''}
                      </p>
                    </div>
                    <Status
                      tone={
                        rep.estado === 'confirmado'
                          ? 'good'
                          : rep.estado === 'descartado'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {rep.estado === 'confirmado'
                        ? 'Confirmado en Materiales'
                        : rep.estado === 'descartado'
                          ? 'Descartado'
                          : 'Pendiente en Logística'}
                    </Status>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
