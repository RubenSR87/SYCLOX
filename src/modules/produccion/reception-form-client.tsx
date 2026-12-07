'use client';

import { AlertTriangle, CheckCircle2, ClipboardCheck, Truck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Callout, Status } from '@/ui/primitives';
import {
  createHttpReceptionPort,
  type EntregaClienteVista,
  type ResumenRecepcionesOrden,
} from './reception-port';

export function ReceptionFormClient({
  ordenId,
  numeroOrden,
  initialSummary,
  canReceive,
  canDeliver = false,
  ordenCantidad = 0,
  estadoOrden = '',
  initialEntrega = null,
}: {
  ordenId: string;
  numeroOrden: string;
  componenteId: string;
  numeroParte: string;
  initialSummary: ResumenRecepcionesOrden;
  canReceive: boolean;
  canDeliver?: boolean;
  ordenCantidad?: number;
  estadoOrden?: string;
  initialEntrega?: EntregaClienteVista | null;
}) {
  const router = useRouter();
  const receptionPort = useMemo(() => createHttpReceptionPort(), []);

  const [summary, setSummary] = useState<ResumenRecepcionesOrden>(initialSummary);
  const [entrega, setEntrega] = useState<EntregaClienteVista | null>(
    initialEntrega ?? initialSummary.entregaCliente ?? null,
  );
  const [currentEstadoOrden, setCurrentEstadoOrden] = useState(estadoOrden);
  const availableLotes = summary.lotes.filter((l) => !l.bloqueado && l.disponibles > 0);
  const [liberacionId, setLiberacionId] = useState(
    availableLotes[0]?.liberacionId ?? summary.lotes[0]?.liberacionId ?? '',
  );
  const [cantidad, setCantidad] = useState(
    String(availableLotes[0]?.disponibles ?? 1),
  );
  const availableLot = availableLotes.find((lot) => lot.liberacionId === liberacionId);
  const [referencia, setReferencia] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const [delivDate, setDelivDate] = useState('2026-12-06');
  const [delivRef, setDelivRef] = useState(
    initialSummary.recepciones[0]?.referencia || `GUIA-${numeroOrden}`,
  );
  const [delivTipo, setDelivTipo] = useState<'lote' | 'pieza' | 'item'>('lote');
  const [delivCodigo, setDelivCodigo] = useState(
    initialSummary.recepciones[0]?.loteCodigo ?? initialSummary.lotes[0]?.loteCodigo ?? numeroOrden,
  );
  const [delivBusy, setDelivBusy] = useState(false);
  const [delivError, setDelivError] = useState<string | null>(null);
  const [delivFeedback, setDelivFeedback] = useState<string | null>(null);
  const delivIdemRef = useRef<string | null>(null);

  const totalRecibidas = summary.lotes
    .filter((l) => !l.bloqueado)
    .reduce((acc, l) => acc + l.recibidas, 0);
  const hasBlockedOpen = summary.lotes.some((l) => l.bloqueado);
  const readyForDelivery =
    !entrega &&
    currentEstadoOrden !== 'entregada' &&
    !hasBlockedOpen &&
    ordenCantidad > 0 &&
    totalRecibidas >= ordenCantidad;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canReceive || submitting || !availableLot) return;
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
      if (refreshed.data.entregaCliente) {
        setEntrega(refreshed.data.entregaCliente);
      }
      if (!delivRef || delivRef === `GUIA-${numeroOrden}`) {
        setDelivRef(res.data.recepcion.referencia);
      }
      setDelivCodigo(res.data.recepcion.loteCodigo);
    }

    idempotencyKeyRef.current = null;
    setReferencia('');
    setSubmitting(false);
    setFeedback(
      `Recepción ${res.data.recepcion.referencia} registrada (${res.data.recepcion.cantidad} uds. del lote ${res.data.recepcion.loteCodigo}).`,
    );
    router.refresh();
  }

  async function handleConfirmDelivery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canDeliver || delivBusy || entrega) return;
    setDelivBusy(true);
    setDelivError(null);
    setDelivFeedback(null);
    if (!delivIdemRef.current) delivIdemRef.current = crypto.randomUUID();

    try {
      const response = await fetch(`/api/v1/ordenes/${encodeURIComponent(ordenId)}/entregas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': delivIdemRef.current,
        },
        body: JSON.stringify({
          fechaEntrega: delivDate,
          referencia: delivRef,
          identificacion: {
            tipo: delivTipo,
            codigo: delivCodigo,
          },
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        data?: { entrega: EntregaClienteVista; orden?: { estado?: string } };
        detail?: string;
      } | null;

      if (!response.ok || !payload?.data?.entrega) {
        setDelivError(payload?.detail ?? 'No se pudo confirmar la entrega al cliente.');
        return;
      }

      delivIdemRef.current = null;
      setEntrega(payload.data.entrega);
      setCurrentEstadoOrden(payload.data.orden?.estado ?? 'entregada');
      setDelivFeedback(
        `Entrega ${payload.data.entrega.referencia} confirmada. El pedido ya aparece como Entregado para Karen y en el Portal Cliente.`,
      );
      router.refresh();
    } catch {
      setDelivError('Error de conexión al confirmar la entrega al cliente.');
    } finally {
      setDelivBusy(false);
    }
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
            {!canReceive ? (
              <p className="muted small">
                Tu perfil tiene acceso de consulta sobre recepciones internas. No incluye registro de recepciones nuevas.
              </p>
            ) : availableLotes.length === 0 ? (
              <div className="stack">
                <p className="muted small">
                  No existen lotes liberados con saldo disponible para recepción en esta orden.
                </p>
                {summary.resumenOrigen && (
                  <Callout
                    title="De quién depende el siguiente lote disponible"
                    icon={AlertTriangle}
                  >
                    {['pendiente', 'programada', 'en_produccion'].includes(summary.resumenOrigen.estadoOrden) ? (
                      <>
                        Esta orden sigue en <strong>Planta</strong> ({summary.resumenOrigen.completadas}/{summary.resumenOrigen.cantidad} uds. procesadas). Primero Planta debe cerrar la última operación y luego <strong>Calidad</strong> debe inspeccionar y liberar el lote conforme.
                      </>
                    ) : summary.resumenOrigen.totalInspecciones === 0 ? (
                      <>
                        Planta finalizó la orden ({summary.resumenOrigen.completadas}/{summary.resumenOrigen.cantidad} uds.). Falta que el área de <strong>Calidad</strong> registre la inspección del lote.
                      </>
                    ) : summary.resumenOrigen.totalLiberaciones === 0 ? (
                      <>
                        Existen {summary.resumenOrigen.totalInspecciones} inspección(es) en Calidad, pero <strong>Calidad</strong> aún no ha liberado saldo conforme para recepción.
                      </>
                    ) : (
                      <>
                        Todos los lotes liberados por Calidad ya fueron recepcionados o están bloqueados por observación de calidad.
                      </>
                    )}
                  </Callout>
                )}
              </div>
            ) : (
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
                    max={availableLot?.disponibles}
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
                <button className="button button--primary" type="submit" disabled={submitting || !availableLot}>
                  <CheckCircle2 size={17} aria-hidden="true" />
                  {submitting ? 'Registrando recepción...' : 'Confirmar recepción'}
                </button>
              </div>
            </form>
            )}
          </div>
        </div>

        <div className="stack">
          <div className="panel">
            <div className="panel-heading">
              <h2>Saldo por lote ({summary.lotes.length})</h2>
            </div>
            {summary.lotes.length === 0 ? (
              <div className="panel-body muted small">
                Aún no hay lotes inspeccionados y liberados en esta orden.
              </div>
            ) : (
            <ul className="records">
              {summary.lotes.map((l) => (
                <li key={l.loteCodigo}>
                  <div className="record-copy">
                    <strong className="code">{l.loteCodigo}</strong>
                    <p>
                      Inspeccionadas: {l.inspeccionadas} · Liberadas: {l.liberadas} · Recibidas:{' '}
                      {l.recibidas} · Disponibles: {l.disponibles}
                    </p>
                    {(l.liberadoPorNombre || l.inspeccionadoPorNombre) && (
                      <p className="small muted">
                        {l.inspeccionadoPorNombre && `Inspeccionado por: ${l.inspeccionadoPorNombre}${l.inspeccionFecha ? ` (${l.inspeccionFecha})` : ''}`}
                        {l.inspeccionadoPorNombre && l.liberadoPorNombre ? ' · ' : ''}
                        {l.liberadoPorNombre && `Liberado por: ${l.liberadoPorNombre}${l.liberadoEn ? ` (${l.liberadoEn})` : ''}`}
                      </p>
                    )}
                  </div>
                  <Status tone={l.bloqueado ? 'danger' : l.disponibles > 0 ? 'good' : 'neutral'}>
                    {l.bloqueado ? 'Bloqueado' : `${l.disponibles} disp.`}
                  </Status>
                </li>
              ))}
            </ul>
            )}
          </div>

          <div className="panel">
            <div className="panel-heading">
              <h2>
                Movimientos de recepción ({summary.recepciones.length} /{' '}
                {summary.totalRecepciones ?? summary.recepciones.length})
              </h2>
            </div>
            {summary.recepciones.length === 0 ? (
              <div className="panel-body muted small">
                Sin movimientos de recepción interna registrados en esta orden.
              </div>
            ) : (
              <>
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
                {(summary.totalRecepciones ?? summary.recepciones.length) > summary.recepciones.length && (
                  <div className="panel-body">
                    <button
                      type="button"
                      className="button button--secondary"
                      disabled={submitting}
                      onClick={() => {
                        void (async () => {
                          setSubmitting(true);
                          const next = await receptionPort.listarRecepciones(ordenId, {
                            pagina: Math.floor(summary.recepciones.length / 20) + 1,
                            limite: 20,
                          });
                          setSubmitting(false);
                          if (next.ok) setSummary({
                            ...next.data, recepciones: [...summary.recepciones, ...next.data.recepciones],
                          });
                        })();
                      }}
                    >
                      Cargar más recepciones (
                      {(summary.totalRecepciones ?? summary.recepciones.length) -
                        summary.recepciones.length}{' '}
                      restantes)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <h2>
            <Truck size={17} aria-hidden="true" />
            Entrega final al cliente (despacho)
          </h2>
          {entrega || currentEstadoOrden === 'entregada' ? (
            <Status tone="good">Entregada al cliente</Status>
          ) : readyForDelivery ? (
            <Status tone="accent">Lista para confirmar entrega</Status>
          ) : (
            <Status tone="neutral">
              {`Recepción ${totalRecibidas}/${ordenCantidad || '?'} uds.`}
            </Status>
          )}
        </div>
        <div className="panel-body stack">
          {entrega || currentEstadoOrden === 'entregada' ? (
            <Callout title="Entrega confirmada al cliente" tone="good" icon={CheckCircle2}>
              {entrega ? (
                <>
                  Guía / Referencia <strong>{entrega.referencia}</strong> · Fecha:{' '}
                  <strong>{entrega.fechaEntrega}</strong> · Identificación ({entrega.identificacion.tipo}):{' '}
                  <strong>{entrega.identificacion.codigo}</strong>. La orden figura como{' '}
                  <strong>Entregada</strong> en Planeamiento y la entrega ya aparece en el{' '}
                  <strong>Portal Cliente (/portal/pedidos)</strong>.
                </>
              ) : (
                <>
                  La orden figura como <strong>Entregada</strong> al cliente.
                </>
              )}
            </Callout>
          ) : !readyForDelivery ? (
            <p className="small muted">
              Completa primero la recepción interna de todas las unidades conformes ({totalRecibidas}/
              {ordenCantidad || '?'} uds.) para habilitar el despacho final al cliente y actualizar el Portal Cliente.
            </p>
          ) : !canDeliver ? (
            <Callout title="Recepción completa · Pendiente de despacho al cliente" tone="accent" icon={Truck}>
              Todas las unidades conformes ({totalRecibidas}/{ordenCantidad} uds.) ya fueron recibidas internamente. Logística (Elsi) o Dirección (Javier) debe confirmar aquí la entrega final para marcar la orden como <strong>Entregada</strong> y publicarla en el Portal Cliente.
            </Callout>
          ) : (
            <form
              className="stack"
              onSubmit={handleConfirmDelivery}
              onChange={() => {
                delivIdemRef.current = null;
                setDelivError(null);
                setDelivFeedback(null);
              }}
            >
              <p className="small muted">
                La recepción interna ya está completa ({totalRecibidas}/{ordenCantidad} uds.). Confirma la entrega final para cerrar la orden como <strong>Entregada</strong> en Planeamiento y mostrar la entrega al cliente en su portal.
              </p>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="deliv-fecha">Fecha de entrega</label>
                  <input
                    id="deliv-fecha"
                    type="date"
                    required
                    value={delivDate}
                    onChange={(e) => setDelivDate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="deliv-ref">Referencia de despacho / Guía</label>
                  <input
                    id="deliv-ref"
                    required
                    value={delivRef}
                    placeholder="Ej. GUIA-REM-0015"
                    onChange={(e) => setDelivRef(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="deliv-tipo">Tipo de identificación</label>
                  <select
                    id="deliv-tipo"
                    value={delivTipo}
                    onChange={(e) => setDelivTipo(e.target.value as 'lote' | 'pieza' | 'item')}
                  >
                    <option value="lote">Lote</option>
                    <option value="pieza">Pieza</option>
                    <option value="item">Ítem</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="deliv-cod">Código entregado</label>
                  <input
                    id="deliv-cod"
                    required
                    value={delivCodigo}
                    onChange={(e) => setDelivCodigo(e.target.value)}
                  />
                </div>
              </div>
              {delivError && (
                <p className="access-error" role="alert">
                  {delivError}
                </p>
              )}
              {delivFeedback && (
                <p className="form-feedback" role="status">
                  {delivFeedback}
                </p>
              )}
              <div className="actions">
                <button type="submit" className="button button--primary" disabled={delivBusy}>
                  <Truck size={17} aria-hidden="true" />
                  {delivBusy ? 'Confirmando entrega...' : 'Confirmar entrega al cliente'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
