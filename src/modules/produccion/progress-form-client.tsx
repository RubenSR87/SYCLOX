'use client';

import { useRouter } from 'next/navigation';
import { Factory, Wrench } from 'lucide-react';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Status } from '@/ui/primitives';
import type { AvanceVista } from './progress-service';

export function ProgressFormClient({
  operaciones,
  maquinas,
  avances,
  canAdjust,
}: {
  operaciones: {
    id: string;
    secuencia: number;
    procesoNombre: string;
    maquinaId: string;
    saldo: number;
    cantidadObjetivo: number;
  }[];
  maquinas: { id: string; nombre: string }[];
  avances: AvanceVista[];
  canAdjust: boolean;
}) {
  const router = useRouter();
  const [operacionId, setOperacionId] = useState(operaciones[0]?.id ?? '');
  const selectedOp = operaciones.find((o) => o.id === operacionId) ?? operaciones[0];
  const [maquinaId, setMaquinaId] = useState(selectedOp?.maquinaId ?? maquinas[0]?.id ?? '');
  const [cantidad, setCantidad] = useState('1');
  const [duracionMin, setDuracionMin] = useState('45');
  const [nota, setNota] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const [adjustingAvanceId, setAdjustingAvanceId] = useState<string | null>(null);
  const [adjustCantidad, setAdjustCantidad] = useState('');
  const [adjustMotivo, setAdjustMotivo] = useState('');
  const adjustKeyRef = useRef<string | null>(null);

  async function handleSubmitProgress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!operacionId) return;

    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    try {
      const response = await fetch(`/api/v1/operaciones/${operacionId}/avances`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          maquinaId,
          cantidad: Number(cantidad),
          duracionMin: Number(duracionMin),
          fechaEjecucion: new Date().toISOString(),
          nota: nota.trim() || null,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: { saldoOperacion: number };
      } | null;

      if (!response.ok) {
        setErrorMessage(payload?.detail ?? 'No se pudo registrar el avance.');
        return;
      }

      idempotencyKeyRef.current = null;
      setSuccessMessage(
        `Avance registrado. Saldo pendiente en la operación: ${payload?.data?.saldoOperacion ?? 0} uds.`,
      );
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al registrar el avance.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdjustSubmit(avance: AvanceVista) {
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!adjustKeyRef.current) {
      adjustKeyRef.current = crypto.randomUUID();
    }

    try {
      const response = await fetch(`/api/v1/avances/${avance.id}/ajustes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': adjustKeyRef.current,
        },
        body: JSON.stringify({
          cantidad: Number(adjustCantidad),
          motivo: adjustMotivo,
          versionEsperada: avance.version,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { detail?: string } | null;

      if (!response.ok) {
        setErrorMessage(payload?.detail ?? 'No se pudo registrar el ajuste.');
        return;
      }

      adjustKeyRef.current = null;
      setAdjustingAvanceId(null);
      setAdjustMotivo('');
      setSuccessMessage('Ajuste auditado guardado conservando el valor original.');
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al ajustar el avance.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="columns">
      <div className="panel">
        <div className="panel-heading">
          <h2>
            <Factory size={17} aria-hidden="true" />
            Registrar avance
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
                <div className="field">
                  <label htmlFor="av-cant">Cantidad procesada</label>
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
                <div className="field">
                  <label htmlFor="av-min">Duración (min)</label>
                  <input
                    id="av-min"
                    type="number"
                    min={1}
                    required
                    value={duracionMin}
                    onChange={(e) => setDuracionMin(e.target.value)}
                  />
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
              <div className="actions">
                <button type="submit" className="button button--primary" disabled={submitting}>
                  <Factory size={17} aria-hidden="true" />
                  {submitting ? 'Registrando...' : 'Registrar avance'}
                </button>
              </div>
            </form>
          )}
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
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', width: '100%' }}>
                  <div className="record-copy">
                    <strong>
                      {av.maquinaNombre} · {av.operarioNombre}
                    </strong>
                    <p>
                      Original: {av.cantidad} uds. ({av.duracionMin} min) · Efectivo:{' '}
                      {av.cantidadEfectiva} uds.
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
