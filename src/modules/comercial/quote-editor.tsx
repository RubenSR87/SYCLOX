'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  Coins,
  FileCheck2,
  Globe,
  History,
  Send,
  Settings2,
  Warehouse,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { LineaCostoEntrada, PermisoCodigo, ResultadoCalculo, VersionCotizacionRecord } from '@/server/db/types';
import { buildCommercialFlowSteps } from '@/modules/flujo/workflow-config';
import { LabelWithHint } from '@/ui/field-hint';
import { FlowStepper } from '@/ui/flow-stepper';
import { ButtonLink, Callout, DataCells, PageHeading, Panel, Status, type Tone } from '@/ui/primitives';
import { PdfDocumentsPanel } from './pdf-documents-panel';
import type { CotizacionDetalle, PedidoAceptadoResumenCotizacion } from './quote-service';

function formatMoney(value: string | null, moneda: string): string {
  if (value === null) return 'Pendiente';
  const num = Number(value);
  const formatted = Number.isFinite(num)
    ? new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num)
    : value;
  return `${moneda} ${formatted}`;
}

function estadoTone(estado: VersionCotizacionRecord['estado']): { label: string; tone: Tone } {
  switch (estado) {
    case 'borrador':
      return { label: 'Borrador', tone: 'accent' };
    case 'pendiente_revision':
      return { label: 'En revisión', tone: 'warning' };
    case 'aprobada':
      return { label: 'Aprobada', tone: 'good' };
    case 'observada':
      return { label: 'Observada', tone: 'warning' };
    case 'rechazada':
      return { label: 'Rechazada', tone: 'danger' };
  }
}

export function QuoteEditor({
  cotizacion,
  version,
  componente,
  canEdit = true,
  canSendReview = true,
  canDecide = false,
  canPublish = false,
  canRegisterOrderAcceptance = false,
  canCreateProductionOrder = false,
  pedidoAceptado = null,
  solicitudOrigen = null,
  permisos = [],
}: {
  cotizacion: CotizacionDetalle;
  version: VersionCotizacionRecord;
  componente: { numeroParte: string; nombre: string; foto: string } | null;
  canEdit?: boolean;
  canSendReview?: boolean;
  canDecide?: boolean;
  canPublish?: boolean;
  canRegisterOrderAcceptance?: boolean;
  canCreateProductionOrder?: boolean;
  pedidoAceptado?: PedidoAceptadoResumenCotizacion | null;
  solicitudOrigen?: { id: string; codigo: string } | null;
  permisos?: readonly PermisoCodigo[];
}) {
  const router = useRouter();
  const isHistoricalView = version.id !== cotizacion.versionActualId;
  const statusInfo = estadoTone(version.estado);

  const [cantidad, setCantidad] = useState(String(version.datos.cantidad));
  const [margenValue, setMargenValue] = useState(version.datos.margenPct);
  const [fechaPropuesta, setFechaPropuesta] = useState(version.fechaPropuesta ?? '');
  const [costos, setCostos] = useState<LineaCostoEntrada[]>(version.datos.costos);
  const [supuestosText, setSupuestosText] = useState(version.datos.supuestos.join('\n'));
  const [calculo, setCalculo] = useState<ResultadoCalculo>(version.calculo);
  const [busy, setBusy] = useState<'calc' | 'save' | 'review' | 'decide' | 'publish' | 'accept' | null>(null);
  const [decisionMotivo, setDecisionMotivo] = useState('');
  const [acceptedOrder, setAcceptedOrder] = useState<PedidoAceptadoResumenCotizacion | null>(pedidoAceptado);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const saveIdemRef = useRef<string | null>(null);
  const reviewIdemRef = useRef<string | null>(null);
  const decideIdemRef = useRef<string | null>(null);
  const publishIdemRef = useRef<string | null>(null);
  const acceptIdemRef = useRef<string | null>(null);

  function buildDatosPayload() {
    return {
      cantidad: Number(cantidad),
      moneda: version.datos.moneda,
      margenPct: margenValue,
      costos: costos.map((line) => ({
        ...line,
        costoUnitario:
          line.costoUnitario === null || line.costoUnitario.trim() === ''
            ? null
            : line.costoUnitario.trim(),
      })),
      supuestos: supuestosText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    };
  }

  async function handleRecalculate() {
    setBusy('calc');
    setErrorMessage(null);
    setMessage(null);

    try {
      const response = await fetch('/api/v1/cotizaciones/calcular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origen: cotizacion.origen,
          datos: buildDatosPayload(),
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: ResultadoCalculo;
      } | null;

      if (!response.ok || !payload?.data) {
        setErrorMessage(payload?.detail ?? 'No se pudo recalcular la cotización.');
        return;
      }

      setCalculo(payload.data);
      setMessage('Cálculo preliminar actualizado desde el servidor.');
    } catch {
      setErrorMessage('Error de conexión al calcular.');
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveNewVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const native = event.nativeEvent as SubmitEvent;
    const submitter = native.submitter as HTMLButtonElement | null;
    if (submitter?.value === 'review') {
      await handleSendToReview();
      return;
    }

    setBusy('save');
    setErrorMessage(null);
    setMessage(null);

    if (!saveIdemRef.current) {
      saveIdemRef.current = crypto.randomUUID();
    }

    try {
      const response = await fetch(`/api/v1/cotizaciones/${cotizacion.id}/versiones`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': saveIdemRef.current,
        },
        body: JSON.stringify({
          versionBaseId: cotizacion.versionActualId,
          datos: buildDatosPayload(),
          fechaPropuesta: fechaPropuesta || null,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: VersionCotizacionRecord;
      } | null;

      if (!response.ok || !payload?.data) {
        setErrorMessage(payload?.detail ?? 'No se pudo guardar la nueva versión.');
        return;
      }

      saveIdemRef.current = null;
      setCalculo(payload.data.calculo);
      setMessage(`Versión ${payload.data.numero} guardada como borrador.`);
      router.push(`/comercial/cotizaciones/${cotizacion.codigo}?version=${payload.data.id}`);
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al guardar la versión.');
    } finally {
      setBusy(null);
    }
  }

  async function handleSendToReview() {
    setBusy('review');
    setErrorMessage(null);
    setMessage(null);

    if (!reviewIdemRef.current) {
      reviewIdemRef.current = crypto.randomUUID();
    }

    try {
      const response = await fetch(
        `/api/v1/cotizaciones/${cotizacion.id}/versiones/${version.id}/envios-a-revision`,
        {
          method: 'POST',
          headers: {
            'Idempotency-Key': reviewIdemRef.current,
          },
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: { versionId: string; estado: string };
      } | null;

      if (!response.ok) {
        setErrorMessage(payload?.detail ?? 'No se pudo enviar la versión a revisión.');
        return;
      }

      reviewIdemRef.current = null;
      setMessage(`Versión ${version.numero} enviada a revisión humana.`);
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al enviar a revisión.');
    } finally {
      setBusy(null);
    }
  }

  async function handleDecide(resultado: 'aprobar' | 'observar' | 'rechazar') {
    setBusy('decide');
    setErrorMessage(null);
    setMessage(null);
    if (!decideIdemRef.current) decideIdemRef.current = crypto.randomUUID();
    try {
      const response = await fetch(
        `/api/v1/cotizaciones/${cotizacion.id}/versiones/${version.id}/decisiones`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': decideIdemRef.current,
          },
          body: JSON.stringify({
            resultado,
            fechaConfirmada: resultado === 'aprobar' ? (fechaPropuesta || version.fechaPropuesta) : undefined,
            motivo: decisionMotivo.trim() || undefined,
          }),
        },
      );
      const payload = (await response.json().catch(() => null)) as { detail?: string } | null;
      if (!response.ok) {
        setErrorMessage(payload?.detail ?? 'No se pudo registrar la decisión.');
        return;
      }
      decideIdemRef.current = null;
      setMessage(
        resultado === 'aprobar'
          ? `Versión ${version.numero} aprobada. Ya puedes publicarla al portal del cliente.`
          : `Decisión (${resultado}) registrada en la versión ${version.numero}.`,
      );
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al decidir la versión.');
    } finally {
      setBusy(null);
    }
  }

  async function handlePublish() {
    setBusy('publish');
    setErrorMessage(null);
    setMessage(null);
    if (!publishIdemRef.current) publishIdemRef.current = crypto.randomUUID();
    try {
      const response = await fetch(
        `/api/v1/cotizaciones/${cotizacion.id}/versiones/${version.id}/publicaciones`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': publishIdemRef.current },
        },
      );
      const payload = (await response.json().catch(() => null)) as { detail?: string } | null;
      if (!response.ok) {
        setErrorMessage(payload?.detail ?? 'No se pudo publicar la cotización.');
        return;
      }
      publishIdemRef.current = null;
      setMessage(`Versión ${version.numero} publicada en el portal del cliente.`);
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al publicar la cotización.');
    } finally {
      setBusy(null);
    }
  }

  async function handleRegisterAcceptance() {
    setBusy('accept');
    setErrorMessage(null);
    setMessage(null);
    if (!acceptIdemRef.current) acceptIdemRef.current = crypto.randomUUID();
    try {
      const response = await fetch(`/api/v1/cotizaciones/${cotizacion.id}/pedidos-aceptados`, {
        method: 'POST',
        headers: { 'Idempotency-Key': acceptIdemRef.current },
      });
      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: { pedido: { id: string; referencia: string; fechaAceptacion: string; items: { cantidad: number }[] } };
      } | null;
      if (!response.ok || !payload?.data?.pedido) {
        setErrorMessage(payload?.detail ?? 'No se pudo registrar la aceptación del cliente.');
        return;
      }
      acceptIdemRef.current = null;
      const p = payload.data.pedido;
      setAcceptedOrder({
        id: p.id,
        referencia: p.referencia,
        fechaAceptacion: p.fechaAceptacion,
        saldoParaOrden: p.items.reduce((sum, i) => sum + i.cantidad, 0),
      });
      setMessage(`Pedido ${p.referencia} habilitado para Planeamiento PCP.`);
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al registrar aceptación.');
    } finally {
      setBusy(null);
    }
  }

  function updateLineCost(index: number, nextCost: string) {
    saveIdemRef.current = null;
    setCostos((prev) =>
      prev.map((line, i) => (i === index ? { ...line, costoUnitario: nextCost } : line)),
    );
  }

  const pieceTitle = componente?.nombre ?? 'Requerimiento sin componente vinculado';
  const piecePart = componente?.numeroParte ?? cotizacion.codigo;
  const piecePhoto = componente?.foto ?? 'pieza-cotizacion';
  const commercialFlow = permisos.length
    ? buildCommercialFlowSteps({
        activeStepId: 'cotizaciones',
        permisos,
        cotizacionCodigo: cotizacion.codigo,
        solicitudId: solicitudOrigen?.id,
        solicitudCodigo: solicitudOrigen?.codigo,
      })
    : { steps: [], previous: null, next: null };

  return (
    <>
      <PageHeading
        title="Preparar cotización"
        eyebrow={cotizacion.codigo}
        description={`${cotizacion.empresaNombre}${cotizacion.referenciaEmite ? ' · ' + cotizacion.referenciaEmite : ''}`}
      >
        <Status tone={statusInfo.tone}>{statusInfo.label}</Status>
        <span className="mono muted small">
          Versión {version.numero} · {isHistoricalView ? 'Revisión histórica' : 'Vigente'}
        </span>
      </PageHeading>
      {commercialFlow.steps.length > 0 && (
        <FlowStepper
          eyebrow={`Flujo comercial · ${cotizacion.codigo}`}
          title="Etapas de cotización y emisión PDF"
          steps={commercialFlow.steps}
          previous={commercialFlow.previous}
          next={commercialFlow.next}
          compact
        />
      )}
      <div className="stack">
        {isHistoricalView && (
          <Callout title="Visualizando una revisión anterior" tone="warning" icon={History}>
            Estás consultando la versión {version.numero}. La versión vigente actual es otra; puedes{' '}
            <Link className="text-link" href={`/comercial/cotizaciones/${cotizacion.codigo}`}>
              volver a la versión vigente
            </Link>
            .
          </Callout>
        )}

        <Callout title="Revisión humana obligatoria" icon={CircleAlert}>
          La versión requiere aprobación de precio y fecha antes de publicarse al cliente.
        </Callout>

        {calculo.advertencias.length > 0 && (
          <Callout
            title="Advertencias del cálculo preliminar"
            tone={calculo.advertencias.some((a) => a.bloqueaAprobacion) ? 'danger' : 'warning'}
            icon={AlertTriangle}
          >
            <ul className="stack" style={{ gap: '4px', paddingLeft: '16px' }}>
              {calculo.advertencias.map((adv, idx) => (
                <li key={`${adv.codigo}-${idx}`}>
                  <strong style={{ display: 'inline' }}>{adv.codigo}</strong>: {adv.mensaje}{' '}
                  {adv.bloqueaAprobacion ? '(Bloquea aprobación)' : '(Informativa)'}
                </li>
              ))}
            </ul>
          </Callout>
        )}

        <div className="columns columns--balanced">
          <div className="stack">
            <Panel title="Origen y componente" icon={Warehouse}>
              <div className="panel-body">
                <div className="quote-hero">
                  <Image
                    src={`/media/stitch/${piecePhoto}.webp`}
                    alt=""
                    fill
                    sizes="(max-width: 980px) 100vw, 48vw"
                  />
                  <Status tone="accent">{piecePart}</Status>
                  <h3>{pieceTitle}</h3>
                </div>
                <DataCells
                  items={[
                    { label: 'Cliente', value: cotizacion.empresaNombre },
                    { label: 'Cantidad solicitada', value: `${cantidad} unidades` },
                    {
                      label: 'Origen',
                      value:
                        cotizacion.origen.tipo === 'solicitud'
                          ? (solicitudOrigen?.codigo ?? cotizacion.origen.solicitudId)
                          : piecePart,
                    },
                  ]}
                />
              </div>
            </Panel>

            <Panel title="Historial de versiones" icon={ClipboardCheck}>
              <ul className="records">
                {cotizacion.versiones.map((v) => {
                  const tone = estadoTone(v.estado);
                  const active = v.id === version.id;
                  return (
                    <li key={v.id}>
                      <div className="record-copy">
                        <strong className="code">
                          Versión {v.numero} {active ? '(abierta)' : ''}
                        </strong>
                        <p>
                          {formatMoney(v.importeTotal, v.moneda)} · Fecha:{' '}
                          {v.fechaPropuesta ?? 'Sin confirmar'}
                        </p>
                      </div>
                      <div className="record-actions">
                        <Status tone={tone.tone}>{tone.label}</Status>
                        {!active && (
                          <Link
                            className="button button--quiet"
                            href={`/comercial/cotizaciones/${cotizacion.codigo}?version=${v.id}`}
                          >
                            Ver v{v.numero}
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>

            <Panel
              title="Desglose de costos por unidad"
              icon={Coins}
              tools={<Status tone="warning">{calculo.moneda}</Status>}
            >
              <div className="panel-body stack">
                <DataCells
                  items={[
                    {
                      label: 'Costo unitario total',
                      value: formatMoney(calculo.costoUnitario, calculo.moneda),
                      note:
                        calculo.costoUnitario === null
                          ? `Parcial conocido: ${formatMoney(calculo.costoParcialConocido, calculo.moneda)}`
                          : 'Por unidad',
                    },
                    {
                      label: 'Fecha cálculo',
                      value: calculo.fechaCalculo,
                    },
                  ]}
                />
                <ul className="records">
                  {costos.map((line, index) => (
                    <li key={`${line.concepto}-${index}`}>
                      <div className="record-copy">
                        <strong>
                          {line.concepto} ({line.clase})
                        </strong>
                        <p>
                          {line.cantidadPorUnidad} {line.unidad}/ud. · Subtotal:{' '}
                          {formatMoney(
                            calculo.desglose[index]?.subtotalPorUnidad ?? null,
                            calculo.moneda,
                          )}
                        </p>
                      </div>
                      <div className="field" style={{ width: '140px' }}>
                        <label htmlFor={`cost-${index}`} className="sr-only">
                          Costo unitario de {line.concepto}
                        </label>
                        <input
                          id={`cost-${index}`}
                          type="number"
                          min={0}
                          step="0.01"
                          value={line.costoUnitario ?? ''}
                          placeholder="Pendiente"
                          onChange={(e) => updateLineCost(index, e.target.value)}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
                <details className="accordion">
                  <summary>
                    <Settings2 size={16} aria-hidden="true" />
                    Ver supuestos técnicos
                    <ChevronDown size={17} aria-hidden="true" />
                  </summary>
                  <div>
                    <textarea
                      aria-label="Supuestos técnicos"
                      rows={3}
                      value={supuestosText}
                      onChange={(e) => {
                        saveIdemRef.current = null;
                        setSupuestosText(e.target.value);
                      }}
                    />
                  </div>
                </details>
              </div>
            </Panel>

            <Panel title="Ajuste por el especialista" icon={Settings2}>
              <div className="panel-body">
                <form
                  id="quote-form"
                  className="form-grid"
                  method="post"
                  onSubmit={handleSaveNewVersion}
                  onChange={() => {
                    saveIdemRef.current = null;
                    setMessage(null);
                    setErrorMessage(null);
                  }}
                >
                  <div className="field">
                    <LabelWithHint
                      htmlFor="quote-margin"
                      label="Margen sobre costo (%)"
                      hint="Al guardar se crea una nueva versión de cotización manteniendo el historial anterior intacto."
                    />
                    <input
                      id="quote-margin"
                      type="number"
                      min={0}
                      max={1000}
                      step="0.01"
                      required
                      value={margenValue}
                      onChange={(event) => setMargenValue(event.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="quote-price">Precio unitario preliminar</label>
                    <input
                      id="quote-price"
                      value={formatMoney(calculo.precioUnitario, calculo.moneda)}
                      readOnly
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="quote-date">Fecha propuesta</label>
                    <input
                      id="quote-date"
                      type="date"
                      value={fechaPropuesta}
                      onChange={(event) => setFechaPropuesta(event.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="quote-quantity">Cantidad</label>
                    <input
                      id="quote-quantity"
                      type="number"
                      min={1}
                      required
                      value={cantidad}
                      onChange={(event) => setCantidad(event.target.value)}
                    />
                  </div>
                {canEdit && (
                  <div className="field field--wide">
                    <button
                      type="button"
                      className="button button--secondary"
                      disabled={busy !== null}
                      onClick={handleRecalculate}
                    >
                      <Coins size={17} aria-hidden="true" />
                      {busy === 'calc' ? 'Calculando...' : 'Calcular en servidor'}
                    </button>
                  </div>
                )}
                </form>
              </div>
            </Panel>
          </div>

          <div className="quote-summary">
            <Panel
              title="Resumen de cotización"
              icon={FileCheck2}
              tools={<Status tone={statusInfo.tone}>{statusInfo.label}</Status>}
            >
              <div className="panel-body stack">
                <dl className="quote-breakdown">
                  <div>
                    <dt>Costo unitario</dt>
                    <dd>{formatMoney(calculo.costoUnitario, calculo.moneda)}</dd>
                  </div>
                  <div>
                    <dt>Margen sobre costo</dt>
                    <dd>{margenValue}%</dd>
                  </div>
                  <div>
                    <dt>Importe por unidad</dt>
                    <dd>{formatMoney(calculo.precioUnitario, calculo.moneda)}</dd>
                  </div>
                </dl>
                <div className="quote-total" aria-live="polite">
                  <span>Total propuesto · {calculo.cantidad} unidades</span>
                  <strong>{formatMoney(calculo.importeTotal, calculo.moneda)}</strong>
                </div>

                {canSendReview && version.estado === 'borrador' && !isHistoricalView && (
                  <button
                    type="submit"
                    form="quote-form"
                    className="button button--primary"
                    value="review"
                    disabled={busy !== null}
                  >
                    <Send size={17} aria-hidden="true" />
                    {busy === 'review' ? 'Enviando...' : 'Enviar a revisión'}
                  </button>
                )}

                {!canDecide && version.estado === 'pendiente_revision' && !isHistoricalView && (
                  <Callout title="En espera de aprobación comercial" icon={CircleAlert}>
                    Esta versión ya fue enviada a revisión. <strong>Dirección (Javier)</strong> o un{' '}
                    <strong>Revisor Comercial</strong> debe aprobarla primero; una vez aprobada, tanto Dirección como <strong>Comercial (Cesia)</strong> podrán publicarla al cliente.
                  </Callout>
                )}

                {canDecide && version.estado === 'pendiente_revision' && !isHistoricalView && (
                  <div className="stack" style={{ paddingTop: '6px', borderTop: '1px solid var(--line)' }}>
                    <div className="field">
                      <label htmlFor="dec-motivo">Observación o motivo (obligatorio si observas/rechazas)</label>
                      <input
                        id="dec-motivo"
                        value={decisionMotivo}
                        onChange={(e) => {
                          decideIdemRef.current = null;
                          setDecisionMotivo(e.target.value);
                        }}
                        placeholder="Ej. Condiciones aprobadas según tarifa vigente"
                      />
                    </div>
                    <button
                      type="button"
                      className="button button--primary"
                      disabled={busy !== null}
                      onClick={() => void handleDecide('aprobar')}
                    >
                      <CheckCircle2 size={17} aria-hidden="true" />
                      {busy === 'decide' ? 'Procesando...' : 'Aprobar versión'}
                    </button>
                    <div className="actions">
                      <button
                        type="button"
                        className="button button--secondary"
                        disabled={busy !== null || !decisionMotivo.trim()}
                        onClick={() => void handleDecide('observar')}
                      >
                        Observar
                      </button>
                      <button
                        type="button"
                        className="button button--quiet"
                        disabled={busy !== null || !decisionMotivo.trim()}
                        onClick={() => void handleDecide('rechazar')}
                      >
                        Rechazar
                      </button>
                    </div>
                  </div>
                )}

                {canPublish &&
                  version.estado === 'aprobada' &&
                  cotizacion.versionPublicadaId !== version.id &&
                  !isHistoricalView && (
                    <button
                      type="button"
                      className="button button--primary"
                      disabled={busy !== null}
                      onClick={() => void handlePublish()}
                    >
                      <Globe size={17} aria-hidden="true" />
                      {busy === 'publish' ? 'Publicando...' : 'Publicar oferta al portal cliente'}
                    </button>
                  )}

                {cotizacion.versionPublicadaId === version.id && (
                  acceptedOrder ? (
                    <div className="stack">
                      <Callout
                        title={`Propuesta aceptada · ${acceptedOrder.referencia}`}
                        tone="good"
                        icon={CheckCircle2}
                      >
                        Aceptada el {acceptedOrder.fechaAceptacion}. Saldo pendiente para emitir orden:{' '}
                        {acceptedOrder.saldoParaOrden} uds.
                      </Callout>
                      {canCreateProductionOrder && (
                        <ButtonLink href="/produccion/nueva-orden" variant="primary" icon={ArrowRight}>
                          Siguiente: Emitir orden en Planeamiento
                        </ButtonLink>
                      )}
                    </div>
                  ) : (
                    <div className="stack">
                      <Callout title="Oferta publicada en Portal cliente" icon={Globe}>
                        El cliente ya puede revisar la propuesta, descargar la Boleta PDF y aceptarla desde su portal para habilitar Planeamiento.
                      </Callout>
                      {canRegisterOrderAcceptance && (
                        <button
                          type="button"
                          className="button button--secondary"
                          disabled={busy !== null}
                          onClick={() => void handleRegisterAcceptance()}
                        >
                          <CheckCircle2 size={17} aria-hidden="true" />
                          {busy === 'accept' ? 'Habilitando...' : 'Registrar aceptación del cliente'}
                        </button>
                      )}
                    </div>
                  )
                )}

                {canEdit && !isHistoricalView && (
                  <button
                    type="submit"
                    form="quote-form"
                    className="button button--secondary"
                    value="draft"
                    disabled={busy !== null}
                  >
                    {busy === 'save'
                      ? 'Guardando nueva versión...'
                      : `Guardar como versión ${cotizacion.versiones[0] ? cotizacion.versiones[0].numero + 1 : version.numero + 1}`}
                  </button>
                )}

                {!canEdit && !canSendReview && !canDecide && !canPublish && (
                  <p className="small muted">
                    Modo consulta: tu perfil permite revisar cifras e historial comercial, sin editar versiones ni enviar a revisión.
                  </p>
                )}

                {errorMessage && (
                  <p className="access-error" role="alert">
                    {errorMessage}
                  </p>
                )}
                {message && (
                  <p className="form-feedback" role="status">
                    {message}
                  </p>
                )}
              </div>
            </Panel>

            <PdfDocumentsPanel
              mode="cotizacion"
              resourceId={cotizacion.id}
              versionId={version.id}
              codigoReferencia={cotizacion.codigo}
              empresaNombre={cotizacion.empresaNombre}
              highlighted={version.estado === 'aprobada' || Boolean(cotizacion.versionPublicadaId)}
            />
          </div>
        </div>
      </div>
    </>
  );
}
