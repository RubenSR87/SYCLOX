'use client';

import { AlertTriangle, CheckCircle2, History, Receipt, Save } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { MovimientoFinancieroDemoRecord } from '@/server/db/types';
import { Callout, DataCells, Panel, Status } from '@/ui/primitives';
import { formatCentimosInput, soles } from './finance-demo';

export function FinanceDetailClient({
  initialItem,
  canManage,
}: {
  initialItem: MovimientoFinancieroDemoRecord;
  canManage: boolean;
}) {
  const router = useRouter();
  const [mov, setMov] = useState<MovimientoFinancieroDemoRecord>(initialItem);

  const [tercero, setTercero] = useState(initialItem.tercero);
  const [concepto, setConcepto] = useState(initialItem.concepto);
  const [importe, setImporte] = useState(formatCentimosInput(initialItem.centimos));
  const [vence, setVence] = useState(initialItem.vence);
  const [estado, setEstado] = useState<'pendiente' | 'registrado'>(initialItem.estado);

  const [busy, setBusy] = useState<'toggle' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  function syncForm(next: MovimientoFinancieroDemoRecord) {
    setMov(next);
    setTercero(next.tercero);
    setConcepto(next.concepto);
    setImporte(formatCentimosInput(next.centimos));
    setVence(next.vence);
    setEstado(next.estado);
  }

  async function patchMovimiento(
    mode: 'toggle' | 'save',
    payload: Record<string, unknown>,
    successMsg: string,
  ) {
    setBusy(mode);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/finanzas/movimientos/${encodeURIComponent(mov.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as {
        data?: MovimientoFinancieroDemoRecord;
        detail?: string;
      };
      if (!res.ok || !body.data) {
        setError(body.detail ?? 'No se pudo actualizar el movimiento financiero DEMO.');
        return;
      }
      syncForm(body.data);
      setFeedback(successMsg);
      router.refresh();
    } catch {
      setError('Error de red al actualizar el documento financiero.');
    } finally {
      setBusy(null);
    }
  }

  function handleQuickToggle() {
    if (!canManage) return;
    const nextEstado = mov.estado === 'pendiente' ? 'registrado' : 'pendiente';
    void patchMovimiento(
      'toggle',
      {
        versionEsperada: mov.version,
        estado: nextEstado,
      },
      nextEstado === 'registrado'
        ? `Documento ${mov.documento} marcado como registrado en DEMO.`
        : `Documento ${mov.documento} reabierto como pendiente.`,
    );
  }

  function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!canManage) return;
    void patchMovimiento(
      'save',
      {
        versionEsperada: mov.version,
        tercero,
        concepto,
        importe,
        vence,
        estado,
      },
      `Cambios guardados en ${mov.documento} (v${mov.version + 1}).`,
    );
  }

  return (
    <div className="panel-stack">
      <Panel title="Resumen del movimiento financiero" icon={Receipt}>
        <div className="panel-body stack-form">
          <div className="quote-total">
            <div>
              <span className="muted" style={{ fontSize: '0.8rem', display: 'block' }}>
                {mov.tipo === 'cobro'
                  ? 'Cuenta por cobrar a cliente (DEMO)'
                  : 'Cuenta por pagar a proveedor (DEMO)'}
              </span>
              <strong>{soles(mov.centimos)}</strong>
            </div>
            <div className="actions">
              <Status tone={mov.tipo === 'cobro' ? 'accent' : 'neutral'}>
                {mov.tipo === 'cobro' ? 'Cobro' : 'Pago a proveedor'}
              </Status>
              <Status tone={mov.estado === 'registrado' ? 'good' : 'warning'}>
                {mov.estado === 'registrado' ? 'Registrado' : 'Pendiente'}
              </Status>
            </div>
          </div>

          <DataCells
            items={[
              { label: 'Documento', value: <span className="code">{mov.documento}</span> },
              { label: 'Cliente / Proveedor', value: mov.tercero },
              { label: 'Concepto', value: mov.concepto },
              { label: 'Fecha emisión', value: mov.fecha },
              { label: 'Vencimiento', value: mov.vence },
              { label: 'Versión', value: `v${mov.version}` },
            ]}
          />

          <div className="actions">
            <Link href="/finanzas" className="button button--secondary">
              Volver a movimientos
            </Link>
            {canManage && (
              <button
                type="button"
                className="button button--primary"
                onClick={handleQuickToggle}
                disabled={busy !== null}
              >
                {busy === 'toggle'
                  ? 'Actualizando...'
                  : mov.estado === 'pendiente'
                    ? 'Marcar como registrado'
                    : 'Reabrir como pendiente'}
              </button>
            )}
          </div>
        </div>
      </Panel>

      {error && (
        <Callout title="Error al actualizar documento" tone="danger" icon={AlertTriangle}>
          {error}
        </Callout>
      )}
      {feedback && (
        <Callout title="Documento actualizado" tone="good" icon={CheckCircle2}>
          {feedback}
        </Callout>
      )}

      {canManage ? (
        <Panel title="Editar datos del movimiento DEMO" icon={Save}>
          <form onSubmit={handleSave} className="panel-body stack-form">
            <div className="form-grid">
              <label className="field">
                <span>Cliente o proveedor</span>
                <input
                  value={tercero}
                  onChange={(e) => setTercero(e.target.value)}
                  required
                  maxLength={120}
                  disabled={busy !== null}
                />
              </label>

              <label className="field">
                <span>Importe (S/)</span>
                <input
                  value={importe}
                  onChange={(e) => setImporte(e.target.value)}
                  required
                  inputMode="decimal"
                  disabled={busy !== null}
                />
              </label>

              <label className="field">
                <span>Vencimiento</span>
                <input
                  type="date"
                  value={vence}
                  onChange={(e) => setVence(e.target.value)}
                  required
                  disabled={busy !== null}
                />
              </label>

              <label className="field">
                <span>Estado</span>
                <select
                  value={estado}
                  onChange={(e) => setEstado(e.target.value as 'pendiente' | 'registrado')}
                  disabled={busy !== null}
                >
                  <option value="pendiente">Pendiente</option>
                  <option value="registrado">Registrado</option>
                </select>
              </label>

              <label className="field field--full">
                <span>Concepto</span>
                <input
                  value={concepto}
                  onChange={(e) => setConcepto(e.target.value)}
                  required
                  maxLength={160}
                  disabled={busy !== null}
                />
              </label>
            </div>

            <div className="actions">
              <button type="submit" className="button button--primary" disabled={busy !== null}>
                <Save size={16} aria-hidden="true" />
                {busy === 'save' ? 'Guardando...' : 'Guardar cambios DEMO'}
              </button>
            </div>
          </form>
        </Panel>
      ) : (
        <Callout title="Modo solo lectura (supervisión)" tone="neutral">
          Solo Administración (Jhuliana) puede editar montos, vencimientos o cambiar el estado de este movimiento DEMO.
        </Callout>
      )}

      <Panel title="Trazabilidad del documento" icon={History}>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Acción</th>
                <th>Detalle</th>
                <th>Responsable</th>
                <th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {[...mov.historial].reverse().map((h, index) => (
                <tr key={`${h.fecha}-${index}`}>
                  <td>
                    <Status
                      tone={h.accion === 'crear' ? 'accent' : h.accion === 'estado' ? 'good' : 'neutral'}
                    >
                      {h.accion}
                    </Status>
                  </td>
                  <td>{h.detalle}</td>
                  <td>{h.actorNombre}</td>
                  <td>{`${h.fecha.slice(0, 10)} ${h.fecha.slice(11, 16)} UTC`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
