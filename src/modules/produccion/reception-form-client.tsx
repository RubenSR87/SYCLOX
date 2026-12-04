'use client';

import { AlertTriangle, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Callout, Status } from '@/ui/primitives';
import {
  createHttpReceptionPort,
  createSyntheticQualityAndReceptionPorts,
  type ResumenRecepcionesOrden,
} from './reception-port';

export function ReceptionFormClient({
  ordenId,
  numeroOrden,
  componenteId,
  numeroParte,
  initialSummary,
}: {
  ordenId: string;
  numeroOrden: string;
  componenteId: string;
  numeroParte: string;
  initialSummary: ResumenRecepcionesOrden;
}) {
  const ports = useMemo(
    () =>
      createSyntheticQualityAndReceptionPorts({
        ordenId,
        numeroOrden,
        componenteId,
        numeroParte,
      }),
    [ordenId, numeroOrden, componenteId, numeroParte],
  );
  const receptionPort = useMemo(
    () => createHttpReceptionPort(ports.receptionPort),
    [ports],
  );

  const [summary, setSummary] = useState<ResumenRecepcionesOrden>(initialSummary);
  const availableLotes = summary.lotes.filter((l) => !l.bloqueado && l.disponibles > 0);
  const [liberacionId, setLiberacionId] = useState(
    availableLotes[0]?.liberacionId ?? summary.lotes[0]?.liberacionId ?? '',
  );
  const [cantidad, setCantidad] = useState(
    String(availableLotes[0]?.disponibles ?? 1),
  );
  const [referencia, setReferencia] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setFeedback(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    const res = await receptionPort.registrarRecepcion(
      ordenId,
      {
        liberacionId,
        cantidad: Number(cantidad),
        referencia,
        versionEsperada: summary.versionOrden,
      },
      idempotencyKeyRef.current,
    );

    if (!res.ok) {
      setSubmitting(false);
      setErrorMessage(res.detail);
      return;
    }

    const refreshed = await receptionPort.listarRecepciones(ordenId);
    if (refreshed.ok) {
      setSummary(refreshed.data);
    }

    idempotencyKeyRef.current = null;
    setReferencia('');
    setSubmitting(false);
    setFeedback(
      `Recepción ${res.data.recepcion.referencia} registrada (${res.data.recepcion.cantidad} uds. del lote ${res.data.recepcion.loteCodigo}).`,
    );
  }

  return (
    <div className="stack">
      {summary.lotes.some((l) => l.bloqueado) && (
        <Callout title="Lotes bloqueados por Calidad" tone="warning" icon={AlertTriangle}>
          Solo los lotes liberados conforme admiten recepción interna parcial o total. Los lotes bloqueados muestran disponible 0.
        </Callout>
      )}

      <div className="columns">
        <div className="panel">
          <div className="panel-heading">
            <h2>
              <ClipboardCheck size={17} aria-hidden="true" />
              Registrar recepción parcial por lote
            </h2>
          </div>
          <div className="panel-body">
            <form
              className="stack"
              method="post"
              onSubmit={handleSubmit}
              onChange={() => {
                idempotencyKeyRef.current = null;
                setErrorMessage(null);
                setFeedback(null);
              }}
            >
              <div className="form-grid">
                <div className="field field--wide">
                  <label htmlFor="rec-lote">Lote liberado</label>
                  <select
                    id="rec-lote"
                    value={liberacionId}
                    onChange={(e) => setLiberacionId(e.target.value)}
                    required
                  >
                    {summary.lotes.map((l) => (
                      <option key={l.liberacionId} value={l.liberacionId}>
                        {l.loteCodigo} · {l.bloqueado ? 'BLOQUEADO' : `Disponible: ${l.disponibles} uds.`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="rec-cant">Cantidad recibida</label>
                  <input
                    id="rec-cant"
                    type="number"
                    min={1}
                    required
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="rec-ref">Referencia de recepción</label>
                  <input
                    id="rec-ref"
                    required
                    placeholder="Ej. REC-INT-002"
                    value={referencia}
                    onChange={(e) => setReferencia(e.target.value)}
                  />
                </div>
              </div>

              {errorMessage && (
                <p className="access-error" role="alert">
                  {errorMessage}
                </p>
              )}
              {feedback && (
                <p className="form-feedback" role="status">
                  {feedback}
                </p>
              )}

              <div className="actions">
                <button className="button button--primary" type="submit" disabled={submitting}>
                  <CheckCircle2 size={17} aria-hidden="true" />
                  {submitting ? 'Registrando recepción...' : 'Confirmar recepción'}
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="stack">
          <div className="panel">
            <div className="panel-heading">
              <h2>Saldo por lote ({summary.lotes.length})</h2>
            </div>
            <ul className="records">
              {summary.lotes.map((l) => (
                <li key={l.loteCodigo}>
                  <div className="record-copy">
                    <strong className="code">{l.loteCodigo}</strong>
                    <p>
                      Inspeccionadas: {l.inspeccionadas} · Liberadas: {l.liberadas} · Recibidas:{' '}
                      {l.recibidas} · Disponibles: {l.disponibles}
                    </p>
                  </div>
                  <Status tone={l.bloqueado ? 'danger' : l.disponibles > 0 ? 'good' : 'neutral'}>
                    {l.bloqueado ? 'Bloqueado' : `${l.disponibles} disp.`}
                  </Status>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel">
            <div className="panel-heading">
              <h2>Movimientos de recepción ({summary.recepciones.length})</h2>
            </div>
            <ul className="records">
              {summary.recepciones.map((r) => (
                <li key={r.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {r.referencia} · {r.loteCodigo}
                    </strong>
                    <p>{r.recibidaEn.slice(0, 10)}</p>
                  </div>
                  <Status tone="good">{r.cantidad} uds.</Status>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
