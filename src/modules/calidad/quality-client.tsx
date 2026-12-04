'use client';

import { useRouter } from 'next/navigation';
import { AlertTriangle, Check, Plus, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Callout, DataCells, Status, type Tone } from '@/ui/primitives';
import {
  createHttpQualityPort,
  type EventoTrazabilidad,
  type InspeccionVista,
  type ResultadoInspeccion,
} from './quality-port';

function resultTone(res: ResultadoInspeccion): { label: string; tone: Tone } {
  switch (res) {
    case 'conforme':
      return { label: 'Conforme', tone: 'good' };
    case 'observada':
      return { label: 'Observada', tone: 'warning' };
    case 'no_conforme':
      return { label: 'No conforme', tone: 'danger' };
  }
}

export function QualityDetailClient({
  ordenId,
  initialInspecciones,
  initialEventos,
  canTrace,
  canRelease,
  canRegularize,
}: {
  ordenId: string;
  numeroOrden: string;
  componenteId: string;
  numeroParte: string;
  initialInspecciones: InspeccionVista[];
  initialEventos: EventoTrazabilidad[];
  canTrace: boolean;
  canRelease: boolean;
  canRegularize: boolean;
}) {
  const qualityPort = useMemo(() => createHttpQualityPort(), []);

  const [inspecciones, setInspecciones] = useState<InspeccionVista[]>(initialInspecciones);
  const [eventos, setEventos] = useState<EventoTrazabilidad[]>(initialEventos);
  const [regTargetId, setRegTargetId] = useState<string | null>(null);
  const [regMotivo, setRegMotivo] = useState('');
  const [regResult, setRegResult] = useState<ResultadoInspeccion>('conforme');
  const [libQty, setLibQty] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const reloadQualityState = useCallback(async () => {
    const [inspRes, trazRes] = await Promise.all([
      qualityPort.listarInspecciones({ ordenId }),
      canTrace ? qualityPort.consultarTrazabilidad({ ordenId }) : null,
    ]);
    if (inspRes.ok) setInspecciones(inspRes.data);
    if (trazRes?.ok) setEventos(trazRes.data);
  }, [canTrace, ordenId, qualityPort]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      qualityPort.listarInspecciones({ ordenId }),
      canTrace ? qualityPort.consultarTrazabilidad({ ordenId }) : null,
    ]).then(([inspRes, trazRes]) => {
      if (!active) return;
      if (inspRes.ok) setInspecciones(inspRes.data);
      if (trazRes?.ok) setEventos(trazRes.data);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [canTrace, ordenId, qualityPort]);

  async function handleRegularize(insp: InspeccionVista) {
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    const res = await qualityPort.regularizarInspeccion(
      insp.id,
      {
        resultado: regResult,
        motivo: regMotivo,
        versionEsperada: insp.version,
      },
      crypto.randomUUID(),
    );
    setBusy(false);
    if (!res.ok) {
      setErrorMessage(res.detail);
      return;
    }
    setRegTargetId(null);
    setRegMotivo('');
    setFeedback(
      `Inspección ${insp.loteCodigo ?? insp.id} regularizada como "${res.data.inspeccion.resultadoEfectivo}" conservando el resultado original "${res.data.inspeccion.resultado}".`,
    );
    await reloadQualityState();
  }

  async function handleRelease(insp: InspeccionVista) {
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    const qty = Number(libQty[insp.id] ?? insp.cantidadInspeccionada ?? 0);
    const res = await qualityPort.liberarLote(
      insp.id,
      {
        cantidad: qty,
        versionEsperada: insp.versionOrden ?? 3,
      },
      crypto.randomUUID(),
    );
    setBusy(false);
    if (!res.ok) {
      setErrorMessage(res.detail);
      return;
    }
    setFeedback(
      `Liberadas ${res.data.liberacion.cantidad} piezas del lote ${res.data.liberacion.loteCodigo}.`,
    );
    await reloadQualityState();
  }

  const hasBlocked = inspecciones.some((i) => i.resultadoEfectivo !== 'conforme');

  return (
    <div className="stack">
      {hasBlocked && (
        <Callout title="Lote con observación o no conformidad abierta" icon={AlertTriangle} tone="danger">
          Un lote no conforme bloquea su liberación y recepción hasta registrar una regularización conforme explícita.
        </Callout>
      )}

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

      <div className="columns">
        <div className="panel">
          <div className="panel-heading">
            <h2>
              <ShieldCheck size={17} aria-hidden="true" />
              Inspecciones y liberaciones por lote ({inspecciones.length})
            </h2>
          </div>
          <ul className="records">
            {inspecciones.map((insp) => {
              const effBadge = resultTone(insp.resultadoEfectivo);
              const origBadge = resultTone(insp.resultado);
              const pendingRelease = Math.max(
                0,
                (insp.cantidadInspeccionada ?? 0) - insp.liberadoTotal,
              );
              return (
                <li key={insp.id} style={{ display: 'grid', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', width: '100%' }}>
                    <div className="record-copy">
                      <strong className="code">
                        {insp.loteCodigo ?? insp.id} · {insp.cantidadInspeccionada ?? 0} uds.
                      </strong>
                      <p>{insp.observacion}</p>
                    </div>
                    <div className="record-actions">
                      <Status tone={effBadge.tone}>Efectivo: {effBadge.label}</Status>
                      {insp.resultado !== insp.resultadoEfectivo && (
                        <Status tone={origBadge.tone}>Original: {origBadge.label}</Status>
                      )}
                    </div>
                  </div>
                  <DataCells
                    items={[
                      {
                        label: 'Certificado',
                        value: insp.certificadoEstado === 'disponible' ? 'Disponible' : 'Pendiente',
                      },
                      { label: 'Liberadas', value: `${insp.liberadoTotal} uds.` },
                      { label: 'Pend. liberar', value: `${pendingRelease} uds.` },
                    ]}
                  />
                  <div className="actions">
                    {canRegularize && insp.resultadoEfectivo !== 'conforme' && (
                      <button
                        type="button"
                        className="button button--secondary"
                        disabled={busy}
                        onClick={() =>
                          setRegTargetId(regTargetId === insp.id ? null : insp.id)
                        }
                      >
                        Regularizar
                      </button>
                    )}
                    {canRelease && insp.resultadoEfectivo === 'conforme' && pendingRelease > 0 && (
                      <div className="actions">
                        <input
                          type="number"
                          min={1}
                          max={pendingRelease}
                          aria-label={`Cantidad a liberar de ${insp.loteCodigo ?? insp.id}`}
                          value={libQty[insp.id] ?? String(pendingRelease)}
                          onChange={(e) =>
                            setLibQty((prev) => ({ ...prev, [insp.id]: e.target.value }))
                          }
                          style={{ width: '92px', minHeight: '40px', padding: '6px 8px' }}
                        />
                        <button
                          type="button"
                          className="button button--primary"
                          disabled={busy}
                          onClick={() => void handleRelease(insp)}
                        >
                          Liberar lote
                        </button>
                      </div>
                    )}
                  </div>
                  {canRegularize && regTargetId === insp.id && (
                    <div className="form-grid" style={{ width: '100%' }}>
                      <div className="field">
                        <label htmlFor={`reg-res-${insp.id}`}>Resultado de regularización</label>
                        <select
                          id={`reg-res-${insp.id}`}
                          value={regResult}
                          onChange={(e) => setRegResult(e.target.value as ResultadoInspeccion)}
                        >
                          <option value="conforme">Conforme</option>
                          <option value="observada">Observada</option>
                          <option value="no_conforme">No conforme</option>
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor={`reg-mot-${insp.id}`}>Motivo y evidencia</label>
                        <input
                          id={`reg-mot-${insp.id}`}
                          value={regMotivo}
                          placeholder="Motivo técnico de la regularización"
                          onChange={(e) => setRegMotivo(e.target.value)}
                        />
                      </div>
                      <div className="actions field--wide">
                        <button
                          type="button"
                          className="button button--dark"
                          disabled={busy || !regMotivo.trim()}
                          onClick={() => void handleRegularize(insp)}
                        >
                          Confirmar regularización
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <h2>Trazabilidad ({eventos.length})</h2>
          </div>
          <div className="panel-body">
            <ol className="timeline">
              {eventos.map((ev) => (
                <li key={ev.id}>
                  <span className="timeline-icon">
                    <Check size={16} aria-hidden="true" />
                  </span>
                  <div className="timeline-head">
                    <strong>{ev.referencia}</strong>
                    <time dateTime={ev.ocurridoEn}>{ev.ocurridoEn.slice(0, 10)}</time>
                  </div>
                  <p className="small muted">
                    {ev.tipo} {ev.estado ? `· ${ev.estado}` : ''}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NewInspectionFormClient({
  ordenes,
  initialOrden,
}: {
  ordenes: {
    id: string;
    numeroOrden: string;
    componenteId: string;
    numeroParte: string;
    estado?: string;
    completadas?: number;
  }[];
  initialOrden?: string;
}) {
  const router = useRouter();
  const qualityPort = useMemo(() => createHttpQualityPort(), []);

  const defaultOrder =
    (initialOrden
      ? ordenes.find(
          (o) =>
            o.id === initialOrden ||
            o.numeroOrden.toUpperCase() === initialOrden.trim().toUpperCase(),
        )
      : undefined) ??
    ordenes.find((o) => o.estado === 'pendiente_calidad') ??
    ordenes[0];

  const [ordenId, setOrdenId] = useState(defaultOrder?.id ?? '');
  const selectedOrder = ordenes.find((o) => o.id === ordenId) ?? ordenes[0];
  const [loteCodigo, setLoteCodigo] = useState('LOTE-01');
  const [cantidadInspeccionada, setCantidadInspeccionada] = useState('40');
  const [fecha, setFecha] = useState('2026-12-04');
  const [resultado, setResultado] = useState<ResultadoInspeccion>('conforme');
  const [caracteristica, setCaracteristica] = useState('Ø exterior');
  const [valorMedido, setValorMedido] = useState('185.00');
  const [unidadMedida, setUnidadMedida] = useState('mm');
  const [observacion, setObservacion] = useState('');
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

    const res = await qualityPort.crearInspeccion(
      {
        ordenId: selectedOrder?.id,
        componenteId: selectedOrder?.componenteId,
        fecha,
        resultado,
        observacion,
        loteCodigo,
        cantidadInspeccionada: Number(cantidadInspeccionada),
        mediciones: [
          {
            caracteristica,
            valor: valorMedido,
            unidad: unidadMedida,
          },
        ],
      },
      idempotencyKeyRef.current,
    );

    setSubmitting(false);
    if (!res.ok) {
      setErrorMessage(res.detail);
      return;
    }

    idempotencyKeyRef.current = null;
    setFeedback(`Inspección ${res.data.id} (${res.data.loteCodigo ?? ''}) registrada como ${res.data.resultado}.`);
    if (selectedOrder) {
      router.push('/calidad/' + selectedOrder.numeroOrden);
      router.refresh();
    }
  }

  return (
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
        <div className="field">
          <label htmlFor="qa-orden">Orden asociada</label>
          <select
            id="qa-orden"
            value={ordenId}
            onChange={(e) => setOrdenId(e.target.value)}
            required
          >
            {ordenes.map((o) => (
              <option key={o.id} value={o.id}>
                {o.numeroOrden} · {o.numeroParte}
                {o.estado ? ` (${o.estado})` : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="qa-lote">Código de lote</label>
          <input
            id="qa-lote"
            required
            value={loteCodigo}
            onChange={(e) => setLoteCodigo(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qa-cant">Cantidad inspeccionada</label>
          <input
            id="qa-cant"
            type="number"
            min={1}
            required
            value={cantidadInspeccionada}
            onChange={(e) => setCantidadInspeccionada(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qa-fecha">Fecha de inspección</label>
          <input
            id="qa-fecha"
            type="date"
            required
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qa-resultado">Resultado</label>
          <select
            id="qa-resultado"
            value={resultado}
            onChange={(e) => setResultado(e.target.value as ResultadoInspeccion)}
          >
            <option value="conforme">Conforme</option>
            <option value="observada">Observada</option>
            <option value="no_conforme">No conforme</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="qa-med-car">Característica medida</label>
          <input
            id="qa-med-car"
            value={caracteristica}
            onChange={(e) => setCaracteristica(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qa-med-val">Valor medido</label>
          <input
            id="qa-med-val"
            value={valorMedido}
            onChange={(e) => setValorMedido(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="qa-med-uni">Unidad</label>
          <input
            id="qa-med-uni"
            value={unidadMedida}
            onChange={(e) => setUnidadMedida(e.target.value)}
          />
        </div>
        <div className="field field--wide">
          <label htmlFor="qa-obs">Observaciones</label>
          <textarea
            id="qa-obs"
            rows={3}
            required
            value={observacion}
            onChange={(e) => setObservacion(e.target.value)}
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
          <Plus size={17} aria-hidden="true" />
          {submitting ? 'Registrando inspección...' : 'Registrar inspección'}
        </button>
      </div>
    </form>
  );
}
