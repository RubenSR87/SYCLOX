'use client';

import { Package, Plus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Callout, DataCells, Status } from '@/ui/primitives';
import {
  createHttpMaterialsPort,
  type ConsumoVista,
  type TotalConsumoVista,
} from './materials-port';

export function MaterialsClient({
  ordenId,
  ordenCerrada,
  materiales,
  initialConsumos,
  initialTotalConsumos,
  initialTotales,
  canCreate = true,
  canAdjust = true,
}: {
  ordenId: string;
  ordenCerrada: boolean;
  materiales: { id: string; nombre: string }[];
  initialConsumos: ConsumoVista[];
  initialTotalConsumos?: number;
  initialTotales: TotalConsumoVista[];
  canCreate?: boolean;
  canAdjust?: boolean;
}) {
  const port = useMemo(() => createHttpMaterialsPort(), []);

  const [consumos, setConsumos] = useState<ConsumoVista[]>(initialConsumos);
  const [totalConsumos, setTotalConsumos] = useState(
    initialTotalConsumos ?? initialConsumos.length,
  );
  const [totales, setTotales] = useState<TotalConsumoVista[]>(initialTotales);
  const [materialId, setMaterialId] = useState(materiales[0]?.id ?? 'mat-bronce-660');
  const [unidad, setUnidad] = useState<'kg' | 'm' | 'unidad'>('kg');
  const [cantidad, setCantidad] = useState('1.000');
  const [fecha, setFecha] = useState('2026-12-04');

  const [adjustId, setAdjustId] = useState<string | null>(null);
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustMotivo, setAdjustMotivo] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const idemRef = useRef<string | null>(null);

  async function reload(nextLimite?: number) {
    const limite = nextLimite ?? Math.max(20, consumos.length);
    const res = await port.listarConsumos(ordenId, { pagina: 1, limite });
    if (res.ok) {
      setConsumos(res.data.consumos);
      setTotalConsumos(res.data.total ?? res.data.consumos.length);
      setTotales(res.data.totales);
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

  return (
    <div className="stack">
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
              <h2>Movimientos registrados ({consumos.length} / {totalConsumos})</h2>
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
                        Original: {c.cantidad} {c.unidad} · Efectivo: {c.cantidadEfectiva} {c.unidad} · {c.fecha}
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
                      onClick={() => void reload(consumos.length + 20)}
                    >
                      Cargar más consumos ({totalConsumos - consumos.length} restantes)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-heading">
            <h2>
              <Plus size={17} aria-hidden="true" />
              Registrar consumo
            </h2>
          </div>
          <div className="panel-body">
            {!canCreate ? (
              <p className="muted small">
                Tu perfil tiene acceso en modo consulta para consumos de materiales. No incluye registro ni ajustes de consumo.
              </p>
            ) : (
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
