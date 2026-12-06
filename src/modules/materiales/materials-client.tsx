'use client';

import { CheckCircle2, ClipboardCheck, Layers, Package, Plus, XCircle } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { ReporteMaterialPlantaRecord } from '@/server/db/types';
import { Callout, DataCells, Panel, Status, type Tone } from '@/ui/primitives';
import {
  createHttpMaterialsPort,
  type ConsumoVista,
  type TotalConsumoVista,
} from './materials-port';
import type { ContextoMaterialesOrden, EstadoOperacionMaterial } from './materials-service';

function opTone(estado: EstadoOperacionMaterial): { label: string; tone: Tone } {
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

export function MaterialsClient({
  ordenId,
  ordenCerrada,
  canCreate,
  canAdjust,
  materiales,
  initialConsumos,
  initialTotalConsumos,
  initialTotales,
  initialContexto,
}: {
  ordenId: string;
  ordenCerrada: boolean;
  canCreate: boolean;
  canAdjust: boolean;
  materiales: { id: string; nombre: string }[];
  initialConsumos: ConsumoVista[];
  initialTotalConsumos?: number;
  initialTotales: TotalConsumoVista[];
  initialContexto?: ContextoMaterialesOrden;
}) {
  const port = useMemo(() => createHttpMaterialsPort(), []);

  const [consumos, setConsumos] = useState<ConsumoVista[]>(initialConsumos);
  const [totalConsumos, setTotalConsumos] = useState(
    initialTotalConsumos ?? initialConsumos.length,
  );
  const [totales, setTotales] = useState<TotalConsumoVista[]>(initialTotales);
  const [contexto, setContexto] = useState<ContextoMaterialesOrden | undefined>(initialContexto);

  const [materialId, setMaterialId] = useState(
    initialContexto?.materialBaseId ?? materiales[0]?.id ?? 'mat-bronce-660',
  );
  const [unidad, setUnidad] = useState<'kg' | 'm' | 'unidad'>('kg');
  const [cantidad, setCantidad] = useState('1.000');
  const [fecha, setFecha] = useState('2026-12-05');

  const [adjustId, setAdjustId] = useState<string | null>(null);
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustMotivo, setAdjustMotivo] = useState('');

  const [confirmQtyByRep, setConfirmQtyByRep] = useState<Record<string, string>>({});
  const [discardRepId, setDiscardRepId] = useState<string | null>(null);
  const [discardMotivo, setDiscardMotivo] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const idemRef = useRef<string | null>(null);

  async function reload(append = false) {
    const pagina = append ? Math.floor(consumos.length / 20) + 1 : 1;
    const [res, ctxRes] = await Promise.all([
      port.listarConsumos(ordenId, { pagina, limite: 20 }),
      fetch(`/api/v1/ordenes/${encodeURIComponent(ordenId)}/materiales-contexto`, {
        cache: 'no-store',
      }).catch(() => null),
    ]);
    if (res.ok) {
      setConsumos(append ? [...consumos, ...res.data.consumos] : res.data.consumos);
      setTotalConsumos(res.data.total ?? res.data.consumos.length);
      setTotales(res.data.totales);
    }
    if (ctxRes && ctxRes.ok) {
      const body = (await ctxRes.json().catch(() => null)) as {
        data?: ContextoMaterialesOrden;
      } | null;
      if (body?.data) setContexto(body.data);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);

    if (!idemRef.current) {
      idemRef.current = crypto.randomUUID();
    }

    const res = await port.registrarConsumo(
      ordenId,
      { materialId, unidad, cantidad, fecha },
      idemRef.current,
    );
    setBusy(false);

    if (!res.ok) {
      setErrorMessage(res.detail);
      return;
    }

    idemRef.current = null;
    setFeedback(`Consumo registrado: ${res.data.cantidadEfectiva} ${res.data.unidad}.`);
    await reload();
  }

  async function handleAdjust(cons: ConsumoVista) {
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);

    const res = await port.ajustarConsumo(
      cons.id,
      {
        cantidad: adjustQty,
        motivo: adjustMotivo,
        versionEsperada: cons.version,
      },
      crypto.randomUUID(),
    );
    setBusy(false);

    if (!res.ok) {
      setErrorMessage(res.detail);
      return;
    }

    setAdjustId(null);
    setAdjustMotivo('');
    setFeedback(
      `Consumo ajustado a ${res.data.consumo.cantidadEfectiva} ${res.data.consumo.unidad} (original ${res.data.consumo.cantidad} conservado).`,
    );
    await reload();
  }

  async function handleConfirmReport(rep: ReporteMaterialPlantaRecord) {
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const qty = (confirmQtyByRep[rep.id] ?? rep.cantidad).trim();
      const res = await fetch(
        `/api/v1/materiales/reportes/${encodeURIComponent(rep.id)}/resolver`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
          },
          body: JSON.stringify({
            accion: 'confirmar',
            cantidad: qty,
          }),
        },
      );
      const body = (await res.json().catch(() => null)) as { detail?: string } | null;
      if (!res.ok) {
        setErrorMessage(body?.detail ?? 'No se pudo confirmar el reporte de Planta.');
        return;
      }
      setFeedback(
        `Consumo confirmado desde Sec. ${rep.secuencia} (${qty} ${rep.unidad} de ${rep.materialNombre}).`,
      );
      await reload();
    } catch {
      setErrorMessage('Error de red al confirmar el reporte de material.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDiscardReport(rep: ReporteMaterialPlantaRecord) {
    setBusy(true);
    setErrorMessage(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/v1/materiales/reportes/${encodeURIComponent(rep.id)}/resolver`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': crypto.randomUUID(),
          },
          body: JSON.stringify({
            accion: 'descartar',
            motivo: discardMotivo,
          }),
        },
      );
      const body = (await res.json().catch(() => null)) as { detail?: string } | null;
      if (!res.ok) {
        setErrorMessage(body?.detail ?? 'No se pudo descartar el reporte.');
        return;
      }
      setDiscardRepId(null);
      setDiscardMotivo('');
      setFeedback(`Reporte de Sec. ${rep.secuencia} descartado.`);
      await reload();
    } catch {
      setErrorMessage('Error de red al descartar el reporte.');
    } finally {
      setBusy(false);
    }
  }

  const pendientesPlanta = (contexto?.reportesPlanta ?? []).filter((r) => r.estado === 'pendiente');

  return (
    <div className="panel-stack">
      {ordenCerrada && (
        <Callout title="Orden cerrada para consumos" tone="warning" icon={Package}>
          La orden ya fue recibida o entregada y no admite nuevos consumos ni ajustes ordinarios.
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

      {contexto && (
        <Panel
          title="Contexto operativo de la orden (Planta -> Materiales)"
          icon={Layers}
          tools={
            contexto.materialBaseNombre ? (
              <Status tone="accent">Material base: {contexto.materialBaseNombre}</Status>
            ) : undefined
          }
        >
          {contexto.operaciones.length === 0 ? (
            <div className="panel-body muted small">
              Esta orden aún no tiene operaciones programadas en Planta.
            </div>
          ) : (
            <ul className="records">
              {contexto.operaciones.map((op) => {
                const badge = opTone(op.estadoEjecucion);
                return (
                  <li key={op.id}>
                    <div className="record-copy">
                      <strong className="code">
                        Sec. {op.secuencia} · {op.procesoNombre}
                      </strong>
                      <p>
                        {op.operarioNombre} · {op.maquinaNombre} · Procesadas: {op.completadas}/{op.cantidadObjetivo} uds.
                      </p>
                      {op.notasAvance.length > 0 && (
                        <p className="small muted">
                          Notas de taller: {op.notasAvance.join(' | ')}
                        </p>
                      )}
                    </div>
                    <Status tone={badge.tone}>{badge.label}</Status>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      )}

      {contexto && (
        <Panel
          title="Reportes de material enviados desde Planta"
          icon={ClipboardCheck}
          tools={
            <Status tone={pendientesPlanta.length > 0 ? 'warning' : 'good'}>
              {pendientesPlanta.length === 1
                ? '1 pendiente'
                : `${pendientesPlanta.length} pendientes`}
            </Status>
          }
        >
          {contexto.reportesPlanta.length === 0 ? (
            <div className="panel-body muted small">
              Planta aún no ha enviado reportes de retiro o consumo para esta orden. También puedes registrar o importar consumos manualmente abajo.
            </div>
          ) : (
            <ul className="records">
              {contexto.reportesPlanta.map((rep) => (
                <li key={rep.id} style={{ display: 'grid', gap: 10 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 10,
                      width: '100%',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div className="record-copy">
                      <strong className="code">
                        Sec. {rep.secuencia} · {rep.procesoNombre} · {rep.materialNombre}
                      </strong>
                      <p>
                        Reportado por {rep.reportadoPorNombre}: {rep.cantidad} {rep.unidad} ({rep.fecha})
                        {rep.nota ? ` · "${rep.nota}"` : ''}
                      </p>
                      {rep.motivoResolucion && rep.estado !== 'pendiente' && (
                        <p className="small muted">
                          Resuelto por {rep.resueltoPorNombre}: {rep.motivoResolucion}
                        </p>
                      )}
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
                        ? 'Confirmado'
                        : rep.estado === 'descartado'
                          ? 'Descartado'
                          : 'Pendiente por confirmar'}
                    </Status>
                  </div>

                  {canCreate && !ordenCerrada && rep.estado === 'pendiente' && (
                    <div className="actions" style={{ alignItems: 'end', flexWrap: 'wrap' }}>
                      <label className="field" style={{ maxWidth: 160 }}>
                        <span>Cantidad a imputar ({rep.unidad})</span>
                        <input
                          type="number"
                          min={0.001}
                          step="0.001"
                          value={confirmQtyByRep[rep.id] ?? rep.cantidad}
                          onChange={(e) =>
                            setConfirmQtyByRep((prev) => ({ ...prev, [rep.id]: e.target.value }))
                          }
                          disabled={busy}
                        />
                      </label>
                      <button
                        type="button"
                        className="button button--primary"
                        disabled={busy}
                        onClick={() => void handleConfirmReport(rep)}
                      >
                        <CheckCircle2 size={15} aria-hidden="true" />
                        Confirmar consumo
                      </button>
                      <button
                        type="button"
                        className="button button--quiet"
                        disabled={busy}
                        onClick={() => {
                          setDiscardRepId(discardRepId === rep.id ? null : rep.id);
                          setDiscardMotivo('');
                        }}
                      >
                        <XCircle size={15} aria-hidden="true" />
                        Descartar
                      </button>
                    </div>
                  )}

                  {canCreate && !ordenCerrada && discardRepId === rep.id && (
                    <div className="form-grid" style={{ width: '100%' }}>
                      <div className="field field--wide">
                        <label htmlFor={`disc-mot-${rep.id}`}>Motivo para descartar reporte</label>
                        <input
                          id={`disc-mot-${rep.id}`}
                          value={discardMotivo}
                          placeholder="Ej. Material duplicado o retazo reutilizable sin consumo neto"
                          onChange={(e) => setDiscardMotivo(e.target.value)}
                          disabled={busy}
                        />
                      </div>
                      <div className="actions field--wide">
                        <button
                          type="button"
                          className="button button--dark"
                          disabled={busy || !discardMotivo.trim()}
                          onClick={() => void handleDiscardReport(rep)}
                        >
                          Confirmar descarte
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <div className="columns">
        <div className="stack">
          <div className="panel">
            <div className="panel-heading">
              <h2>
                <Package size={17} aria-hidden="true" />
                Totales por material y unidad
              </h2>
            </div>
            <div className="panel-body">
              <DataCells
                items={totales.map((t) => ({
                  label: `${t.materialNombre} (${t.unidad})`,
                  value: `${t.registrado} ${t.unidad}`,
                  note: t.previsto ? `Previsto: ${t.previsto} ${t.unidad}` : 'Sin previsto',
                }))}
              />
            </div>
          </div>

          <div className="panel">
            <div className="panel-heading">
              <h2>
                Movimientos registrados ({consumos.length} / {totalConsumos})
              </h2>
            </div>
            {consumos.length === 0 ? (
              <div className="panel-body muted small">
                Aún no se han registrado consumos de material en esta orden.
              </div>
            ) : (
              <>
                <ul className="records">
                  {consumos.map((c) => (
                    <li key={c.id} style={{ display: 'grid', gap: '8px' }}>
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
                            {c.materialNombre} · {c.unidad}
                          </strong>
                          <p>
                            Original: {c.cantidad} {c.unidad} · Efectivo: {c.cantidadEfectiva}{' '}
                            {c.unidad} · {c.fecha}
                          </p>
                        </div>
                        <div className="record-actions">
                          <Status tone="accent">
                            {c.cantidadEfectiva} {c.unidad}
                          </Status>
                          {canAdjust && !ordenCerrada && (
                            <button
                              type="button"
                              className="button button--quiet"
                              onClick={() => {
                                setAdjustId(adjustId === c.id ? null : c.id);
                                setAdjustQty(c.cantidadEfectiva);
                              }}
                            >
                              Ajustar
                            </button>
                          )}
                        </div>
                      </div>
                      {canAdjust && adjustId === c.id && (
                        <div className="form-grid" style={{ width: '100%' }}>
                          <div className="field">
                            <label htmlFor={`adj-c-${c.id}`}>Cantidad efectiva (0 anula)</label>
                            <input
                              id={`adj-c-${c.id}`}
                              type="number"
                              min={0}
                              step="0.001"
                              value={adjustQty}
                              onChange={(e) => setAdjustQty(e.target.value)}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`adj-m-${c.id}`}>Motivo</label>
                            <input
                              id={`adj-m-${c.id}`}
                              value={adjustMotivo}
                              placeholder="Motivo del ajuste"
                              onChange={(e) => setAdjustMotivo(e.target.value)}
                            />
                          </div>
                          <div className="actions field--wide">
                            <button
                              type="button"
                              className="button button--dark"
                              disabled={busy || !adjustMotivo.trim()}
                              onClick={() => void handleAdjust(c)}
                            >
                              Confirmar ajuste
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                {totalConsumos > consumos.length && (
                  <div className="panel-body">
                    <button
                      type="button"
                      className="button button--secondary"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        await reload(true);
                        setBusy(false);
                      }}
                    >
                      Cargar más consumos ({totalConsumos - consumos.length} restantes)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {canCreate && (
          <div className="panel">
            <div className="panel-heading">
              <h2>
                <Plus size={17} aria-hidden="true" />
                Registrar consumo
              </h2>
            </div>
            <div className="panel-body">
              <form
                className="stack"
                method="post"
                onSubmit={handleSubmit}
                onChange={() => {
                  idemRef.current = null;
                  setErrorMessage(null);
                  setFeedback(null);
                }}
              >
                <div className="form-grid">
                  <div className="field field--wide">
                    <label htmlFor="cons-mat">Material</label>
                    <select
                      id="cons-mat"
                      disabled={ordenCerrada}
                      value={materialId}
                      onChange={(e) => setMaterialId(e.target.value)}
                    >
                      {materiales.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nombre}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="cons-uni">Unidad</label>
                    <select
                      id="cons-uni"
                      disabled={ordenCerrada}
                      value={unidad}
                      onChange={(e) => setUnidad(e.target.value as 'kg' | 'm' | 'unidad')}
                    >
                      <option value="kg">kg</option>
                      <option value="m">m</option>
                      <option value="unidad">unidad</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="cons-cant">Cantidad</label>
                    <input
                      id="cons-cant"
                      type="number"
                      min={0.001}
                      step="0.001"
                      required
                      disabled={ordenCerrada}
                      value={cantidad}
                      onChange={(e) => setCantidad(e.target.value)}
                    />
                  </div>
                  <div className="field field--wide">
                    <label htmlFor="cons-fecha">Fecha de consumo</label>
                    <input
                      id="cons-fecha"
                      type="date"
                      required
                      disabled={ordenCerrada}
                      value={fecha}
                      onChange={(e) => setFecha(e.target.value)}
                    />
                  </div>
                </div>
                <div className="actions">
                  <button
                    type="submit"
                    className="button button--primary"
                    disabled={busy || ordenCerrada}
                  >
                    <Plus size={17} aria-hidden="true" />
                    {busy ? 'Registrando...' : 'Registrar consumo'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
