'use client';

import { AlertTriangle, CheckCircle2, Clock, History, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { LabelWithHint } from '@/ui/field-hint';
import { ButtonLink, Callout, DataCells, EmptyState, Panel, Status, type Tone } from '@/ui/primitives';
import type { EstadoJornadaDemo, JornadaAsistenciaVista } from './admin-finance-service';
import { soles } from './finance-demo';

function formatHours(minutes: number | null): string {
  if (minutes === null) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h} h ${String(m).padStart(2, '0')} min`;
}

function shiftTone(estado: EstadoJornadaDemo): Tone {
  switch (estado) {
    case 'Validado':
      return 'good';
    case 'Pendiente de revisión':
    case 'Incompleto':
      return 'warning';
    case 'Completo sin validar':
      return 'neutral';
  }
}

export interface AsistenciaDataProps {
  periodo: string;
  trabajadores: {
    id: string;
    codigo: string;
    nombre: string;
    cargo: string;
    area: string;
    activo: boolean;
  }[];
  rows: JornadaAsistenciaVista[];
  resumen: {
    totalJornadas: number;
    jornadasValidadas: number;
    jornadasPendientes: number;
    jornadasInconsistentes: number;
    minutosRegistrados: number;
    minutosPendientesValidacion: number;
    minutosValidados: number;
    minutosComputables: number;
    importeEstimadoValidadoCentimos: number;
  };
}

export function AttendancePanel({
  initialData,
  canReview,
}: {
  initialData: AsistenciaDataProps;
  canReview: boolean;
}) {
  const router = useRouter();
  const [data, setData] = useState<AsistenciaDataProps>(initialData);
  const [periodo, setPeriodo] = useState(initialData.periodo);
  const [workerFilter, setWorkerFilter] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('');
  const [selectedId, setSelectedId] = useState(initialData.rows[0]?.id ?? '');

  // Formulario de marcación manual DEMO
  const activeWorkers = data.trabajadores.filter((t) => t.activo);
  const [punchWorkerId, setPunchWorkerId] = useState(activeWorkers[0]?.id ?? '');
  const [punchDate, setPunchDate] = useState(`${initialData.periodo}-03`);
  const [punchTime, setPunchTime] = useState('08:00');
  const [punchKind, setPunchKind] = useState<'entrada' | 'salida'>('entrada');
  const [punchNota, setPunchNota] = useState('');

  // Formulario de conciliación / validación de jornada
  const selectedRow = data.rows.find((row) => row.id === selectedId) ?? null;
  const [valEntry, setValEntry] = useState(
    selectedRow?.revisada?.entrada ?? selectedRow?.original.entry ?? '08:00',
  );
  const [valExit, setValExit] = useState(
    selectedRow?.revisada?.salida ?? selectedRow?.original.exit ?? '16:00',
  );
  const [valMotivo, setValMotivo] = useState('');

  const [busy, setBusy] = useState<'load' | 'punch' | 'validate' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [punchFeedback, setPunchFeedback] = useState<string | null>(null);
  const punchIdemRef = useRef<string | null>(null);
  const valIdemRef = useRef<string | null>(null);

  function selectRow(row: JornadaAsistenciaVista) {
    setSelectedId(row.id);
    setValEntry(row.revisada?.entrada || row.original.entry || '08:00');
    setValExit(row.revisada?.salida || row.original.exit || '16:00');
    setValMotivo('');
    setError(null);
    setFeedback(null);
    valIdemRef.current = null;
  }

  async function reload(next?: { periodo?: string; workerId?: string; estado?: string }) {
    setBusy('load');
    const p = next?.periodo ?? periodo;
    const w = next?.workerId ?? workerFilter;
    const est = next?.estado ?? estadoFilter;
    const params = new URLSearchParams({ periodo: p });
    if (w) params.set('trabajadorId', w);
    if (est) params.set('estado', est);

    try {
      const res = await fetch(`/api/v1/finanzas/asistencia?${params.toString()}`, { cache: 'no-store' });
      const payload = (await res.json().catch(() => null)) as { data?: AsistenciaDataProps } | null;
      if (res.ok && payload?.data) {
        setData(payload.data);
        const keep = payload.data.rows.find((r) => r.id === selectedId) ?? payload.data.rows[0];
        if (keep) {
          setSelectedId(keep.id);
          setValEntry(keep.revisada?.entrada || keep.original.entry || '08:00');
          setValExit(keep.revisada?.salida || keep.original.exit || '16:00');
        } else {
          setSelectedId('');
        }
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleManualPunch(event: FormEvent) {
    event.preventDefault();
    if (!canReview || busy) return;
    setBusy('punch');
    setError(null);
    setFeedback(null);
    setPunchFeedback(null);
    if (!punchIdemRef.current) punchIdemRef.current = crypto.randomUUID();

    try {
      const res = await fetch('/api/v1/finanzas/asistencia/marcaciones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': punchIdemRef.current,
        },
        body: JSON.stringify({
          trabajadorId: punchWorkerId,
          fecha: punchDate,
          hora: punchTime,
          tipo: punchKind,
          nota: punchNota,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { detail?: string } | null;
      if (!res.ok) {
        setError(payload?.detail ?? 'No se pudo registrar la marcación manual.');
        return;
      }
      punchIdemRef.current = null;
      setPunchNota('');
      const punchMsg = `Marcación ${punchKind} (${punchDate} ${punchTime}) guardada en DEMO.`;
      setFeedback(punchMsg);
      setPunchFeedback(punchMsg);
      const targetPeriod = punchDate.slice(0, 7);
      if (targetPeriod !== periodo) setPeriodo(targetPeriod);
      await reload({ periodo: targetPeriod });
      router.refresh();
    } catch {
      setError('Error de conexión al registrar la marcación.');
    } finally {
      setBusy(null);
    }
  }

  async function handleValidate(event: FormEvent) {
    event.preventDefault();
    if (!canReview || !selectedRow || busy) return;
    setBusy('validate');
    setError(null);
    setFeedback(null);
    if (!valIdemRef.current) valIdemRef.current = crypto.randomUUID();

    try {
      const res = await fetch('/api/v1/finanzas/asistencia/validaciones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': valIdemRef.current,
        },
        body: JSON.stringify({
          trabajadorId: selectedRow.trabajador.id,
          fecha: selectedRow.fecha,
          entrada: valEntry,
          salida: valExit,
          motivo: valMotivo,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { detail?: string } | null;
      if (!res.ok) {
        setError(payload?.detail ?? 'No se pudo validar la jornada.');
        return;
      }
      valIdemRef.current = null;
      setValMotivo('');
      setFeedback(
        `Jornada de ${selectedRow.trabajador.nombre} (${selectedRow.fecha}) validada (${valEntry}–${valExit}). Ya computa para pago.`,
      );
      await reload();
      router.refresh();
    } catch {
      setError('Error de conexión al validar la jornada.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="stack">
      <Callout title="Regla de cómputo: solo las horas validadas pasan a Pagos al personal" icon={AlertTriangle}>
        Las jornadas <strong>Pendientes de revisión</strong>, <strong>Incompletas</strong> o{' '}
        <strong>Completas sin validar</strong> muestran <strong>0 min computables</strong> hasta que Administración valide la entrada y salida. No se almacenan datos biométricos ni existe conexión en línea con el huellero.
      </Callout>

      <Panel
        title="Resumen de horas del periodo"
        icon={Clock}
        tools={
          <ButtonLink href={`/finanzas/pagos-personal?periodo=${encodeURIComponent(data.periodo)}`} variant="primary">
            Ir a Paso 3 · Pagos al personal
          </ButtonLink>
        }
      >
        <div className="panel-body stack">
          <div className="finance-formula-box">
            <div className="finance-formula-metric">
              <span>Horas registradas</span>
              <strong>{formatHours(data.resumen.minutosRegistrados)}</strong>
            </div>
            <div className="finance-formula-metric">
              <span>Pendientes de validar</span>
              <strong>{formatHours(data.resumen.minutosPendientesValidacion)}</strong>
            </div>
            <div className="finance-formula-metric">
              <span>Horas validadas</span>
              <strong>{formatHours(data.resumen.minutosValidados)}</strong>
            </div>
            <div className="finance-formula-metric">
              <span>Computables para pago</span>
              <strong>{soles(data.resumen.importeEstimadoValidadoCentimos)}</strong>
            </div>
          </div>

          <DataCells
            items={[
              { label: 'Jornadas en periodo', value: String(data.resumen.totalJornadas) },
              { label: 'Validadas', value: String(data.resumen.jornadasValidadas) },
              { label: 'Sin validar', value: String(data.resumen.jornadasPendientes) },
              { label: 'Con inconsistencias', value: String(data.resumen.jornadasInconsistentes) },
            ]}
          />
        </div>
      </Panel>

      <Panel title="Filtrar jornadas por periodo, trabajador y estado">
        <div className="panel-body">
          <form
            className="filter-form"
            onSubmit={(e) => {
              e.preventDefault();
              void reload();
            }}
          >
            <div className="field">
              <label htmlFor="att-period">Periodo</label>
              <input
                id="att-period"
                type="month"
                value={periodo}
                onChange={(e) => {
                  const nextPeriod = e.target.value;
                  setPeriodo(nextPeriod);
                  void reload({ periodo: nextPeriod });
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="att-worker">Trabajador</label>
              <select
                id="att-worker"
                value={workerFilter}
                onChange={(e) => {
                  setWorkerFilter(e.target.value);
                  void reload({ workerId: e.target.value });
                }}
              >
                <option value="">Todos</option>
                {data.trabajadores.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.codigo} · {t.nombre} {!t.activo ? '(Inactivo)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="att-state">Estado</label>
              <select
                id="att-state"
                value={estadoFilter}
                onChange={(e) => {
                  setEstadoFilter(e.target.value);
                  void reload({ estado: e.target.value });
                }}
              >
                <option value="">Todos</option>
                <option value="Validado">Validado</option>
                <option value="Pendiente de revisión">Pendiente de revisión</option>
                <option value="Incompleto">Incompleto</option>
                <option value="Completo sin validar">Completo sin validar</option>
              </select>
            </div>
            <button type="submit" className="button button--dark" disabled={busy === 'load'}>
              Consultar
            </button>
          </form>
        </div>
      </Panel>

      <div className="columns">
        <div className="stack">
          <Panel
            title={`Marcaciones y jornadas (${data.periodo})`}
            tools={<Status>{data.rows.length} {data.rows.length === 1 ? 'jornada' : 'jornadas'}</Status>}
          >
            <div className="panel-body">
              {data.rows.length === 0 ? (
                <EmptyState title="Sin jornadas en este periodo">
                  No existen marcaciones para {data.periodo}. Puedes registrar una marcación manual o cambiar el periodo.
                </EmptyState>
              ) : (
                <div className="table-wrap" tabIndex={0} role="region" aria-label="Jornadas DEMO">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Trabajador</th>
                        <th scope="col">Fecha</th>
                        <th scope="col">Entrada / Salida</th>
                        <th scope="col">Computable</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((row) => (
                        <tr key={row.id}>
                          <td>
                            <strong>{row.trabajador.nombre}</strong>
                            <div className="small muted">
                              {row.trabajador.codigo} · {row.trabajador.area}
                            </div>
                          </td>
                          <td className="num">{row.fecha}</td>
                          <td className="num">
                            {row.revisada?.entrada ?? (row.original.entry || 'Sin entrada')} –{' '}
                            {row.revisada?.salida ?? (row.original.exit || 'Sin salida')}
                          </td>
                          <td className="num">
                            {row.minutosComputables > 0 ? (
                              <strong>{row.minutosComputables} min</strong>
                            ) : (
                              <span className="muted">0 min ({row.minutosRegistrados ?? '—'} reg.)</span>
                            )}
                          </td>
                          <td>
                            <Status tone={shiftTone(row.estado)}>{row.estado}</Status>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="button button--secondary"
                              onClick={() => selectRow(row)}
                            >
                              {row.id === selectedRow?.id ? 'Abierta' : 'Revisar'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Panel>

          {canReview && (
            <Panel title="Registrar marcación manual DEMO" icon={Plus}>
              <div className="panel-body">
                <form
                  className="stack"
                  onSubmit={handleManualPunch}
                  onChange={() => {
                    punchIdemRef.current = null;
                    setError(null);
                  }}
                >
                  <div className="form-grid">
                    <div className="field field--wide">
                      <label htmlFor="punch-worker">Trabajador activo</label>
                      <select
                        id="punch-worker"
                        value={punchWorkerId}
                        onChange={(e) => setPunchWorkerId(e.target.value)}
                        required
                        disabled={activeWorkers.length === 0}
                      >
                        {activeWorkers.length === 0 ? (
                          <option value="">Sin trabajadores activos</option>
                        ) : (
                          activeWorkers.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.codigo} · {w.nombre}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="punch-date">Fecha</label>
                      <input
                        id="punch-date"
                        type="date"
                        required
                        value={punchDate}
                        onChange={(e) => setPunchDate(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="punch-time">Hora</label>
                      <input
                        id="punch-time"
                        type="time"
                        required
                        value={punchTime}
                        onChange={(e) => setPunchTime(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="punch-kind">Tipo</label>
                      <select
                        id="punch-kind"
                        value={punchKind}
                        onChange={(e) => setPunchKind(e.target.value as 'entrada' | 'salida')}
                      >
                        <option value="entrada">Entrada</option>
                        <option value="salida">Salida</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="punch-nota">Nota (opcional)</label>
                      <input
                        id="punch-nota"
                        value={punchNota}
                        placeholder="Ej. Olvido de marcación"
                        onChange={(e) => setPunchNota(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="actions">
                    <button
                      type="submit"
                      className="button button--secondary"
                      disabled={busy !== null || activeWorkers.length === 0}
                    >
                      <Plus size={16} aria-hidden="true" />
                      {busy === 'punch' ? 'Registrando...' : 'Agregar marcación manual'}
                    </button>
                  </div>
                  {punchFeedback && (
                    <p className="form-feedback" role="status">
                      {punchFeedback}
                    </p>
                  )}
                </form>
              </div>
            </Panel>
          )}
        </div>

        <Panel
          title={
            selectedRow
              ? `Conciliación · ${selectedRow.trabajador.nombre} (${selectedRow.fecha})`
              : 'Conciliación de jornada'
          }
          icon={CheckCircle2}
          tools={
            selectedRow && (
              <Status tone={shiftTone(selectedRow.estado)}>{selectedRow.estado}</Status>
            )
          }
        >
          <div className="panel-body stack">
            {!selectedRow ? (
              <EmptyState title="Selecciona una jornada">
                Elige una fila de la tabla para revisar sus marcaciones, duplicados o validar las horas.
              </EmptyState>
            ) : (
              <>
                {selectedRow.motivoNoPagable && (
                  <Callout title="Por qué aún no computa para pago" tone="warning" icon={AlertTriangle}>
                    {selectedRow.motivoNoPagable}
                  </Callout>
                )}

                <DataCells
                  items={[
                    {
                      label: 'Original',
                      value: `${selectedRow.original.entry || 'sin entrada'} – ${selectedRow.original.exit || 'sin salida'}`,
                    },
                    {
                      label: 'Marcaciones en día',
                      value: `${selectedRow.marcaciones.length}${selectedRow.duplicado ? ' (Duplicadas)' : ''}`,
                    },
                    {
                      label: 'Minutos computables',
                      value: `${selectedRow.minutosComputables} min`,
                    },
                    {
                      label: 'Tarifa trabajador',
                      value: `${soles(selectedRow.trabajador.tarifaHoraCentimos)}/h`,
                    },
                  ]}
                />

                {selectedRow.marcaciones.length > 0 && (
                  <div className="stack">
                    <strong className="small">Marcaciones registradas ese día</strong>
                    <ul className="records">
                      {selectedRow.marcaciones.map((p) => (
                        <li key={p.id}>
                          <div className="record-copy">
                            <strong className="code">
                              {p.tipo.toUpperCase()} · {p.hora}
                            </strong>
                            <p>{p.nota}</p>
                          </div>
                          <Status tone={p.origen === 'manual' ? 'accent' : 'neutral'}>
                            {p.origen === 'manual' ? 'Manual' : 'Base DEMO'}
                          </Status>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedRow.historial.length > 0 && (
                  <div className="stack">
                    <strong className="small">
                      <History size={14} style={{ display: 'inline', marginRight: '6px' }} />
                      Historial de revisiones ({selectedRow.historial.length})
                    </strong>
                    <ul className="records" aria-label="Historial de revisiones">
                      {selectedRow.historial.map((rev) => (
                        <li key={rev.id}>
                          <div className="record-copy">
                            <strong className="code">
                              {rev.entrada} – {rev.salida}
                            </strong>
                            <p>
                              {rev.motivo} · Por {rev.actorNombre} ({rev.creadoEn.slice(0, 10)})
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {canReview ? (
                  <form
                    className="stack"
                    onSubmit={handleValidate}
                    onChange={() => {
                      valIdemRef.current = null;
                      setError(null);
                      setFeedback(null);
                    }}
                  >
                    <hr className="fin-divider" />
                    <div className="form-grid">
                      <div className="field">
                        <LabelWithHint
                          htmlFor="val-entrada"
                          label="Entrada validada"
                          hint="Solo las jornadas conciliadas y validadas aquí suman horas computables para el Paso 3 (Pagos al personal)."
                        />
                        <input
                          id="val-entrada"
                          type="time"
                          required
                          value={valEntry}
                          onChange={(e) => setValEntry(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="val-salida">Salida validada</label>
                        <input
                          id="val-salida"
                          type="time"
                          required
                          value={valExit}
                          onChange={(e) => setValExit(e.target.value)}
                        />
                      </div>
                      <div className="field field--wide">
                        <label htmlFor="val-motivo">Motivo / justificación</label>
                        <input
                          id="val-motivo"
                          required
                          maxLength={200}
                          value={valMotivo}
                          placeholder="Ej. Marcación duplicada conciliada con supervisión"
                          onChange={(e) => setValMotivo(e.target.value)}
                        />
                      </div>
                    </div>

                    {error && (
                      <p className="access-error" role="alert">
                        {error}
                      </p>
                    )}
                    {feedback && (
                      <p className="form-feedback" role="status">
                        {feedback}
                      </p>
                    )}

                    <div className="actions">
                      <button
                        type="submit"
                        className="button button--primary"
                        disabled={busy !== null}
                      >
                        <CheckCircle2 size={16} aria-hidden="true" />
                        {busy === 'validate' ? 'Guardando...' : 'Validar en DEMO'}
                      </button>
                      <Link
                        href={`/finanzas/pagos-personal?periodo=${encodeURIComponent(data.periodo)}`}
                        className="button button--quiet"
                      >
                        Ver en Pagos al personal
                      </Link>
                    </div>
                  </form>
                ) : (
                  <Callout title="Modo supervisión (solo lectura)">
                    Tu perfil permite revisar el detalle de marcaciones e historial sin alterar validaciones.
                  </Callout>
                )}
              </>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
