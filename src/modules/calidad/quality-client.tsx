'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Check, CheckCircle2, FileUp, Plus, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { LabelWithHint } from '@/ui/field-hint';
import { Callout, DataCells, Status, type Tone } from '@/ui/primitives';
import { StepWizard } from '@/ui/step-wizard';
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
  numeroOrden,
  initialInspecciones,
  initialTotalInspecciones,
  initialEventos,
  canTrace,
  canRelease,
  canRegularize,
  canReadCertificate = true,
  canUploadCertificate = false,
  ordenCantidad = 0,
  estadoOrden = '',
  canReadReceptions = false,
}: {
  ordenId: string;
  numeroOrden: string;
  componenteId: string;
  numeroParte: string;
  initialInspecciones: InspeccionVista[];
  initialTotalInspecciones?: number;
  initialEventos: EventoTrazabilidad[];
  canTrace: boolean;
  canRelease: boolean;
  canRegularize: boolean;
  canReadCertificate?: boolean;
  canUploadCertificate?: boolean;
  ordenCantidad?: number;
  estadoOrden?: string;
  canReadReceptions?: boolean;
}) {
  const router = useRouter();
  const qualityPort = useMemo(() => createHttpQualityPort(), []);

  const [inspecciones, setInspecciones] = useState<InspeccionVista[]>(initialInspecciones);
  const [totalInspecciones, setTotalInspecciones] = useState(
    initialTotalInspecciones ?? initialInspecciones.length,
  );
  const [eventos, setEventos] = useState<EventoTrazabilidad[]>(initialEventos);
  const [regTargetId, setRegTargetId] = useState<string | null>(null);
  const [regMotivo, setRegMotivo] = useState('');
  const [regResult, setRegResult] = useState<ResultadoInspeccion>('conforme');
  const [certTargetId, setCertTargetId] = useState<string | null>(null);
  const [certFiles, setCertFiles] = useState<Record<string, File | null>>({});
  const [libQty, setLibQty] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const reloadQualityState = useCallback(async () => {
    const [inspRes, trazRes] = await Promise.all([
      qualityPort.listarInspecciones({ ordenId, pagina: 1, limite: 20 }),
      canTrace ? qualityPort.consultarTrazabilidad({ ordenId }) : null,
    ]);
    if (inspRes.ok) {
      setInspecciones(inspRes.data);
      setTotalInspecciones(inspRes.meta?.total ?? inspRes.data.length);
    }
    if (trazRes?.ok) setEventos(trazRes.data);
  }, [canTrace, ordenId, qualityPort]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      qualityPort.listarInspecciones({ ordenId, pagina: 1, limite: 20 }),
      canTrace ? qualityPort.consultarTrazabilidad({ ordenId }) : null,
    ]).then(([inspRes, trazRes]) => {
      if (!active) return;
      if (inspRes.ok) {
        setInspecciones(inspRes.data);
        setTotalInspecciones(inspRes.meta?.total ?? inspRes.data.length);
      }
      if (trazRes?.ok) setEventos(trazRes.data);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [canTrace, ordenId, qualityPort]);

  async function handleLoadMoreInspections() {
    setBusy(true);
    setErrorMessage(null);
    const pagina = Math.floor(inspecciones.length / 20) + 1;
    const res = await qualityPort.listarInspecciones({ ordenId, pagina, limite: 20 });
    setBusy(false);
    if (!res.ok) {
      setErrorMessage(res.detail);
      return;
    }
    setInspecciones([...inspecciones, ...res.data]);
    setTotalInspecciones(res.meta?.total ?? res.data.length);
  }

  async function handleUploadCertificate(insp: InspeccionVista) {
    const file = certFiles[insp.id];
    if (!file) {
      setErrorMessage('Selecciona un archivo PDF, PNG o JPEG para vincular el certificado.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    const res = await qualityPort.vincularCertificado(insp.id, {
      archivo: file,
      versionEsperada: insp.version,
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMessage(res.detail);
      return;
    }
    setCertTargetId(null);
    setCertFiles((prev) => ({ ...prev, [insp.id]: null }));
    setFeedback(
      `Certificado "${res.data.certificado?.nombre ?? file.name}" vinculado al lote ${insp.loteCodigo ?? insp.id}.`,
    );
    await reloadQualityState();
  }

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
        versionEsperada: insp.version,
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
    router.refresh();
  }

  const totalLiberadas = inspecciones.reduce(
    (sum, i) => sum + (i.resultadoEfectivo === 'conforme' ? i.liberadoTotal : 0),
    0,
  );
  const totalPendientesLiberar = inspecciones.reduce(
    (sum, i) =>
      sum +
      (i.resultadoEfectivo === 'conforme' && i.loteCodigo
        ? Math.max(0, (i.cantidadInspeccionada ?? 0) - i.liberadoTotal)
        : 0),
    0,
  );
  const totalBloqueadas = inspecciones.reduce(
    (sum, i) => sum + (i.resultadoEfectivo !== 'conforme' ? (i.cantidadInspeccionada ?? 0) : 0),
    0,
  );
  const hasBlocked = inspecciones.some((i) => i.resultadoEfectivo !== 'conforme');

  return (
    <div className="stack">
      {estadoOrden === 'entregada' ? (
        <Callout title="Orden entregada" icon={CheckCircle2} tone="good">
          Todas las liberaciones e ingresos de esta orden ya fueron completados.
        </Callout>
      ) : ordenCantidad > 0 && totalLiberadas >= ordenCantidad ? (
        <Callout
          title="Calidad liberada al 100% · Lista para Recepción"
          icon={CheckCircle2}
          tone="good"
        >
          Se liberaron {totalLiberadas}/{ordenCantidad} uds. conformes.{' '}
          {canReadReceptions && (
            <Link
              className="text-link"
              href={`/produccion/${encodeURIComponent(numeroOrden)}/recepcion`}
            >
              Ir a Recepción interna
            </Link>
          )}
        </Callout>
      ) : totalPendientesLiberar > 0 ? (
        <Callout title="Lotes conformes listos para liberar" icon={ShieldCheck} tone="warning">
          Tienes {totalPendientesLiberar} ud(s). conformes pendientes de liberar. Usa el botón{' '}
          <strong>Liberar lote</strong> en la tarjeta correspondiente.
        </Callout>
      ) : hasBlocked || totalBloqueadas > 0 ? (
        <Callout
          title="Lotes retenidos por dictamen de calidad"
          icon={AlertTriangle}
          tone="danger"
        >
          Un lote observado o no conforme bloquea su liberación y recepción hasta regularizarlo a Conforme.
        </Callout>
      ) : null}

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
              Inspecciones y liberaciones por lote ({inspecciones.length} / {totalInspecciones})
            </h2>
          </div>
          {inspecciones.length === 0 ? (
            <div className="panel-body muted small">
              Aún no se registraron inspecciones de lote para esta orden. Cierra la última operación de producción para habilitar inspecciones.
            </div>
          ) : (
            <>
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
                        value:
                          insp.certificadoEstado === 'disponible' &&
                          insp.certificado &&
                          canReadCertificate ? (
                            <a
                              className="text-link"
                              href={`/api/v1/archivos/${encodeURIComponent(insp.certificado.id)}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {insp.certificado.nombre}
                            </a>
                          ) : insp.certificadoEstado === 'disponible' ? (
                            'Disponible'
                          ) : (
                            'Pendiente'
                          ),
                      },
                      { label: 'Liberadas', value: `${insp.liberadoTotal} uds.` },
                      { label: 'Pend. liberar', value: `${pendingRelease} uds.` },
                    ]}
                  />
                  <div className="actions">
                    {canUploadCertificate && (
                      <button
                        type="button"
                        className="button button--secondary"
                        disabled={busy}
                        onClick={() =>
                          setCertTargetId(certTargetId === insp.id ? null : insp.id)
                        }
                      >
                        <FileUp size={15} aria-hidden="true" />
                        {insp.certificado ? 'Reemplazar certificado' : 'Adjuntar certificado'}
                      </button>
                    )}
                    {canRegularize && (
                      <button
                        type="button"
                        className="button button--secondary"
                        disabled={busy}
                        onClick={() => {
                          if (regTargetId === insp.id) {
                            setRegTargetId(null);
                            return;
                          }
                          setRegResult(
                            insp.resultadoEfectivo === 'conforme' ? 'observada' : 'conforme',
                          );
                          setRegMotivo('');
                          setRegTargetId(insp.id);
                        }}
                      >
                        {insp.resultadoEfectivo === 'conforme' ? 'Cambiar dictamen' : 'Regularizar'}
                      </button>
                    )}
                    {insp.resultadoEfectivo === 'conforme' &&
                    insp.liberadoTotal > 0 &&
                    pendingRelease === 0 ? (
                      <Status tone="good">
                        {`Lote liberado (${insp.liberadoTotal}/${insp.cantidadInspeccionada ?? insp.liberadoTotal} uds.)`}
                      </Status>
                    ) : null}
                    {canRelease &&
                      insp.resultadoEfectivo === 'conforme' &&
                      Boolean(insp.loteCodigo) &&
                      pendingRelease > 0 && (
                        <div className="actions">
                          <label
                            className="small muted"
                            htmlFor={`lib-qty-${insp.id}`}
                          >
                            Cantidad a liberar:
                          </label>
                          <input
                            id={`lib-qty-${insp.id}`}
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
                    {insp.resultadoEfectivo !== 'conforme' && (
                      <span className="small muted">
                        Dictamen {effBadge.label}: regulariza a Conforme para habilitar la liberación.
                      </span>
                    )}
                    {(!insp.loteCodigo || !insp.cantidadInspeccionada) && (
                      <span className="small muted">
                        Inspección referencial sin lote cuantificado. Registra una inspección por lote para liberar unidades.
                      </span>
                    )}
                  </div>
                  {canUploadCertificate && certTargetId === insp.id && (
                    <div className="form-grid" style={{ width: '100%' }}>
                      <div className="field field--wide">
                        <label htmlFor={`cert-file-${insp.id}`}>
                          Archivo de certificado (PDF, PNG o JPEG)
                        </label>
                        <input
                          id={`cert-file-${insp.id}`}
                          type="file"
                          accept="application/pdf,.pdf,image/png,image/jpeg"
                          onChange={(e) =>
                            setCertFiles((prev) => ({
                              ...prev,
                              [insp.id]: e.target.files?.[0] ?? null,
                            }))
                          }
                        />
                      </div>
                      <div className="actions field--wide">
                        <button
                          type="button"
                          className="button button--primary"
                          disabled={busy || !certFiles[insp.id]}
                          onClick={() => void handleUploadCertificate(insp)}
                        >
                          <FileUp size={15} aria-hidden="true" />
                          Subir certificado
                        </button>
                      </div>
                    </div>
                  )}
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
                      <small className="muted field--wide">
                        El resultado original queda conservado en auditoría. Si el lote ya tiene recepciones en Logística no puede revertirse desde conforme.
                      </small>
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
          {totalInspecciones > inspecciones.length && (
            <div className="panel-body">
              <button
                type="button"
                className="button button--secondary"
                disabled={busy}
                onClick={() => void handleLoadMoreInspections()}
              >
                Cargar más inspecciones ({totalInspecciones - inspecciones.length} restantes)
              </button>
            </div>
          )}
            </>
          )}
        </div>

        <div className="panel">
          <div className="panel-heading">
            <h2>Trazabilidad ({eventos.length})</h2>
          </div>
          <div className="panel-body">
            {!canTrace ? (
              <p className="muted small">
                Tu perfil no incluye lectura de cronología transversal de trazabilidad.
              </p>
            ) : eventos.length === 0 ? (
              <p className="muted small">
                Aún no existen eventos de trazabilidad registrados en esta orden.
              </p>
            ) : (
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function orderEstadoLabel(estado?: string): string {
  switch (estado) {
    case 'planificada':
      return 'Planificada';
    case 'programada':
      return 'Programada';
    case 'en_produccion':
      return 'En producción';
    case 'pendiente_calidad':
      return 'Pendiente de calidad';
    case 'liberada':
      return 'Liberada';
    case 'recibida':
      return 'Recibida';
    case 'observada':
      return 'Observada';
    default:
      return estado ? estado.replace(/_/g, ' ') : '';
  }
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
    estadoOperativo?: string;
    liberadas?: number;
    cantidad?: number;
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
    ordenes.find(
      (o) =>
        o.estado === 'pendiente_calidad' &&
        (o.liberadas ?? 0) < (o.cantidad ?? Number.MAX_SAFE_INTEGER),
    ) ??
    ordenes.find((o) => o.estado === 'pendiente_calidad') ??
    ordenes[0];

  const [ordenId, setOrdenId] = useState(defaultOrder?.id ?? '');
  const selectedOrder = ordenes.find((o) => o.id === ordenId) ?? ordenes[0];
  const [loteCodigo, setLoteCodigo] = useState('LOTE-01');
  const [cantidadInspeccionada, setCantidadInspeccionada] = useState('40');
  const [fecha, setFecha] = useState('2026-12-05');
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
      <StepWizard
        submitLabel="Registrar inspección"
        submittingLabel="Registrando inspección..."
        submitting={submitting}
        errorMessage={errorMessage}
        submitIcon={<Plus size={17} aria-hidden="true" />}
        steps={[
          {
            id: 'lote',
            title: 'Orden y lote',
            subtitle: 'Identificación del lote',
            validate: () => {
              if (!ordenId) return 'Selecciona la orden asociada.';
              if (!loteCodigo.trim()) return 'Ingresa el código de lote.';
              if (!Number.isFinite(Number(cantidadInspeccionada)) || Number(cantidadInspeccionada) < 1) {
                return 'La cantidad inspeccionada debe ser mayor o igual a 1.';
              }
              if (!fecha) return 'Indica la fecha de inspección.';
              return null;
            },
            content: (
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
                        {(o.estadoOperativo ?? o.estado)
                          ? ` (${o.estadoOperativo ?? orderEstadoLabel(o.estado)})`
                          : ''}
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
              </div>
            ),
          },
          {
            id: 'mediciones',
            title: 'Mediciones y veredicto',
            subtitle: 'Control dimensional',
            content: (
              <div className="form-grid">
                <div className="field">
                  <LabelWithHint
                    htmlFor="qa-resultado"
                    label="Resultado"
                    hint="Solo los lotes Conforme liberados pasan a Recepción; Observada o No conforme quedan retenidos hasta regularización."
                  />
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
              </div>
            ),
          },
          {
            id: 'confirmar',
            title: 'Observaciones y registro',
            subtitle: 'Confirmar inspección',
            content: (
              <div className="stack">
                <DataCells
                  items={[
                    { label: 'Orden', value: selectedOrder?.numeroOrden ?? ordenId },
                    { label: 'Lote', value: loteCodigo },
                    { label: 'Cantidad', value: `${cantidadInspeccionada} uds.` },
                    { label: 'Resultado', value: resultado },
                  ]}
                />
                <div className="form-grid">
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
              </div>
            ),
          },
        ]}
      />

      {feedback && (
        <p className="form-feedback" role="status">
          {feedback}
        </p>
      )}
    </form>
  );
}
