'use client';

import { useRouter } from 'next/navigation';
import { Factory, Pause, Play, SquareCheck, Timer, Wrench } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Status, type Tone } from '@/ui/primitives';
import {
  computeEffectiveSeconds,
  createHttpExecutionPort,
  type EstadoOperacion,
  type EventoOperacion,
  type TipoEventoOperacion,
} from './execution-port';
import type { AvanceVista } from './progress-service';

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
  }[];
  maquinas: { id: string; nombre: string }[];
  avances: AvanceVista[];
  canAdjust: boolean;
  canCreateEvents?: boolean;
  canCreateProgress?: boolean;
  initialOperacionId?: string;
  actorId?: string;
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
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [clockError, setClockError] = useState<string | null>(null);
  const [clockFeedback, setClockFeedback] = useState<string | null>(null);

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
    setClockFeedback(
      `Evento "${tipo}" registrado. Tiempo efectivo acumulado (sin pausas): ${result.data.tiempoEfectivoMin} min.`,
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
    setSuccessMessage(
      `Avance de piezas registrado. Saldo pendiente en la operación: ${result.data.saldoOperacion} uds.`,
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

  const clockBadge = clockTone(clockState);

  return (
    <div className="columns">
      <div className="stack">
        <div className="panel">
          <div className="panel-heading">
            <h2>
              <Timer size={17} aria-hidden="true" />
              Cronómetro de operación (HU06)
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
                  disabled={submitting || !operacionId || clockState !== 'pendiente'}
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
                  disabled={submitting || !operacionId || clockState !== 'pausada'}
                  onClick={() => void handleClockEvent('reanudacion')}
                >
                  <Play size={16} aria-hidden="true" />
                  Reanudar
                </button>
                <button
                  type="button"
                  className="button button--dark"
                  disabled={submitting || !operacionId || clockState !== 'en_curso'}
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
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="av-op">Operación asignada</label>
                    <select
                      id="av-op"
                      value={operacionId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setOperacionId(nextId);
                        const found = operaciones.find((o) => o.id === nextId);
                        if (found) setMaquinaId(found.maquinaId);
                      }}
                    >
                      {operaciones.map((op) => (
                        <option key={op.id} value={op.id}>
                          Sec. {op.secuencia} · {op.procesoNombre} (Saldo: {op.saldo})
                        </option>
                      ))}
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
                    <label htmlFor="av-cant">Cantidad procesada (piezas)</label>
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
                        Saldo actual de la operación: {selectedOp.saldo} uds.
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
                      <button type="submit" className="button button--primary" disabled={submitting}>
                        <Factory size={17} aria-hidden="true" />
                        {submitting ? 'Registrando...' : 'Registrar piezas'}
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
  );
}
