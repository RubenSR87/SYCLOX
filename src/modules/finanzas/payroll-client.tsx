'use client';

import { AlertTriangle, CheckCircle2, Coins, History, ShieldCheck, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { FieldHint } from '@/ui/field-hint';
import { Callout, DataCells, EmptyState, Panel, Status, type Tone } from '@/ui/primitives';
import type {
  EstadoLiquidacionVisible,
  PagoTrabajadorPeriodoVista,
} from './admin-finance-service';
import { formatCentimosInput, soles } from './finance-demo';

function estadoPagoBadge(estado: EstadoLiquidacionVisible): { label: string; tone: Tone } {
  switch (estado) {
    case 'pendiente':
      return { label: 'Pendiente de revisión', tone: 'neutral' };
    case 'revisado':
      return { label: 'Revisado', tone: 'accent' };
    case 'aprobado':
      return { label: 'Aprobado para pago', tone: 'accent' };
    case 'pagado_parcial':
      return { label: 'Pago parcial DEMO', tone: 'warning' };
    case 'pagado':
      return { label: 'Pagado en DEMO', tone: 'good' };
  }
}

export interface PayrollDataProps {
  periodo: string;
  items: PagoTrabajadorPeriodoVista[];
  totales: {
    totalTrabajadores: number;
    totalMinutosValidados: number;
    totalEstimadoCentimos: number;
    totalAutorizadoCentimos: number;
    totalPagadoCentimos: number;
    saldoPendienteCentimos: number;
  };
}

export function PayrollClient({
  initialData,
  canManage,
  canReview,
}: {
  initialData: PayrollDataProps;
  canManage: boolean;
  canReview: boolean;
}) {
  const router = useRouter();
  const [data, setData] = useState<PayrollDataProps>(initialData);
  const [periodo, setPeriodo] = useState(initialData.periodo);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>(
    initialData.items[0]?.trabajador.id ?? '',
  );

  const selected = data.items.find((i) => i.trabajador.id === selectedWorkerId) ?? null;

  const [fechaPago, setFechaPago] = useState(`${initialData.periodo}-15`);
  const [monto, setMonto] = useState(
    selected && selected.saldoPendienteCentimos > 0
      ? formatCentimosInput(selected.saldoPendienteCentimos)
      : '0.00',
  );
  const [referencia, setReferencia] = useState('');
  const [nota, setNota] = useState('');
  const [ajusteAuditado, setAjusteAuditado] = useState(false);
  const [motivoAjuste, setMotivoAjuste] = useState('');

  const [busy, setBusy] = useState<'load' | 'transition' | 'pay' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const transIdemRef = useRef<string | null>(null);
  const payIdemRef = useRef<string | null>(null);

  function selectWorker(item: PagoTrabajadorPeriodoVista) {
    setSelectedWorkerId(item.trabajador.id);
    setMonto(
      item.saldoPendienteCentimos > 0 ? formatCentimosInput(item.saldoPendienteCentimos) : '',
    );
    setReferencia('');
    setNota('');
    setAjusteAuditado(false);
    setMotivoAjuste('');
    setError(null);
    setFeedback(null);
    transIdemRef.current = null;
    payIdemRef.current = null;
  }

  async function reload(nextPeriod?: string) {
    setBusy('load');
    const p = nextPeriod ?? periodo;
    try {
      const res = await fetch(`/api/v1/finanzas/pagos-personal?periodo=${encodeURIComponent(p)}`, {
        cache: 'no-store',
      });
      const payload = (await res.json().catch(() => null)) as { data?: PayrollDataProps } | null;
      if (res.ok && payload?.data) {
        setData(payload.data);
        const keep =
          payload.data.items.find((i) => i.trabajador.id === selectedWorkerId) ??
          payload.data.items[0];
        if (keep) {
          setSelectedWorkerId(keep.trabajador.id);
          setMonto(
            keep.saldoPendienteCentimos > 0
              ? formatCentimosInput(keep.saldoPendienteCentimos)
              : '',
          );
        } else {
          setSelectedWorkerId('');
        }
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleTransition(item: PagoTrabajadorPeriodoVista, accion: 'revisar' | 'aprobar') {
    if ((!canManage && !canReview) || busy) return;
    const actionName = accion === 'revisar' ? 'marcar como revisada' : 'aprobar para pago DEMO';
    const confirmed = window.confirm(
      `¿Confirmas ${actionName} la estimación de ${item.trabajador.nombre} (${soles(item.importeEstimadoCentimos)}) para el periodo ${data.periodo}?`,
    );
    if (!confirmed) return;

    setBusy('transition');
    setError(null);
    setFeedback(null);
    if (!transIdemRef.current) transIdemRef.current = crypto.randomUUID();

    try {
      const res = await fetch('/api/v1/finanzas/pagos-personal/liquidaciones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': transIdemRef.current,
        },
        body: JSON.stringify({
          trabajadorId: item.trabajador.id,
          periodo: data.periodo,
          accion,
          versionEsperada: item.version,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { detail?: string } | null;
      if (!res.ok) {
        setError(payload?.detail ?? 'No se pudo actualizar el estado de la liquidación.');
        return;
      }
      transIdemRef.current = null;
      setFeedback(
        accion === 'revisar'
          ? `Cálculo de ${item.trabajador.nombre} marcado como revisado.`
          : `Estimación de ${item.trabajador.nombre} aprobada (${soles(item.importeEstimadoCentimos)}). Ya puedes registrar pagos parciales o totales.`,
      );
      await reload();
      router.refresh();
    } catch {
      setError('Error de conexión al procesar la liquidación.');
    } finally {
      setBusy(null);
    }
  }

  async function handlePay(event: FormEvent) {
    event.preventDefault();
    if (!canManage || !selected || busy) return;

    const confirmed = window.confirm(
      `¿Confirmas registrar el pago DEMO ${referencia.toUpperCase()} de S/ ${monto} para ${selected.trabajador.nombre}? Esta simulación no realiza transferencias bancarias reales.`,
    );
    if (!confirmed) return;

    setBusy('pay');
    setError(null);
    setFeedback(null);
    if (!payIdemRef.current) payIdemRef.current = crypto.randomUUID();

    try {
      const res = await fetch('/api/v1/finanzas/pagos-personal/pagos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': payIdemRef.current,
        },
        body: JSON.stringify({
          trabajadorId: selected.trabajador.id,
          periodo: data.periodo,
          fechaPago,
          monto,
          referencia,
          nota,
          ajusteAuditado,
          motivoAjuste: ajusteAuditado ? motivoAjuste : undefined,
          versionEsperada: selected.version,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { detail?: string } | null;
      if (!res.ok) {
        setError(payload?.detail ?? 'No se pudo registrar el pago DEMO.');
        return;
      }
      payIdemRef.current = null;
      setReferencia('');
      setNota('');
      setAjusteAuditado(false);
      setMotivoAjuste('');
      setFeedback(
        `Pago DEMO de S/ ${monto} registrado para ${selected.trabajador.nombre}.`,
      );
      await reload();
      router.refresh();
    } catch {
      setError('Error de conexión al registrar el pago.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="stack">
      <Callout title="Pagos al personal separados de proveedores (simulación DEMO)" icon={Wallet}>
        Fórmula base DEMO: <strong>Horas validadas × Tarifa DEMO por hora</strong>. No utiliza horas productivas de planta ni calcula descuentos, horas extra o transferencias bancarias reales. Las cuentas por pagar a proveedores se gestionan aparte en{' '}
        <Link className="text-link" href="/finanzas">
          Paso 4 · Finanzas
        </Link>
        .
      </Callout>

      <Panel title={`Totales de personal · ${data.periodo}`} icon={Coins}>
        <div className="panel-body stack">
          <div className="quote-total" aria-live="polite">
            <span>Total aprobado por pagar al personal · {data.totales.totalTrabajadores} trabajador(es)</span>
            <strong>{soles(data.totales.totalAutorizadoCentimos)}</strong>
          </div>
          <DataCells
            items={[
              {
                label: 'Horas validadas acumuladas',
                value: `${(data.totales.totalMinutosValidados / 60).toFixed(2)} h`,
              },
              {
                label: 'Estimado bruto (validadas)',
                value: soles(data.totales.totalEstimadoCentimos),
              },
              {
                label: 'Pagado acumulado DEMO',
                value: soles(data.totales.totalPagadoCentimos),
              },
              {
                label: 'Saldo pendiente por pagar',
                value: soles(data.totales.saldoPendienteCentimos),
              },
            ]}
          />
          <form
            className="filter-form"
            onSubmit={(e) => {
              e.preventDefault();
              void reload();
            }}
          >
            <div className="field">
              <label htmlFor="pay-period">Periodo</label>
              <input
                id="pay-period"
                type="month"
                value={periodo}
                onChange={(e) => {
                  const p = e.target.value;
                  setPeriodo(p);
                  void reload(p);
                }}
              />
            </div>
            <button type="submit" className="button button--dark" disabled={busy === 'load'}>
              Actualizar periodo
            </button>
          </form>
        </div>
      </Panel>

      <div className="columns">
        <Panel
          title="Liquidaciones por trabajador"
          icon={Wallet}
          tools={<Status>{data.items.length} trabajadores</Status>}
        >
          <div className="panel-body">
            {data.items.length === 0 ? (
              <EmptyState title="Sin trabajadores con actividad en este periodo">
                Registra trabajadores en Paso 1 o valida jornadas en Paso 2 para generar el cálculo del periodo.
              </EmptyState>
            ) : (
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Pagos al personal DEMO">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Trabajador</th>
                      <th scope="col">Horas validadas</th>
                      <th scope="col">Tarifa DEMO</th>
                      <th scope="col">Estimado</th>
                      <th scope="col">Pagado / Saldo</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Detalle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item) => {
                      const badge = estadoPagoBadge(item.estadoVisible);
                      return (
                        <tr key={item.trabajador.id}>
                          <td>
                            <strong>{item.trabajador.nombre}</strong>
                            <div className="small muted">
                              {item.trabajador.codigo} · {item.jornadasRevisadas}/{item.jornadasTotales} jornadas val.
                            </div>
                          </td>
                          <td className="num">{(item.minutosValidados / 60).toFixed(2)} h</td>
                          <td className="num">{soles(item.tarifaHoraCentimos)}/h</td>
                          <td className="num">
                            <strong>{soles(item.importeAutorizadoCentimos)}</strong>
                          </td>
                          <td className="num">
                            <div>{soles(item.totalPagadoCentimos)} pag.</div>
                            <span className="small muted">{soles(item.saldoPendienteCentimos)} pend.</span>
                          </td>
                          <td>
                            <Status tone={badge.tone}>{badge.label}</Status>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="button button--secondary"
                              onClick={() => selectWorker(item)}
                            >
                              {selected?.trabajador.id === item.trabajador.id ? 'Abierta' : 'Gestionar'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </Panel>

        <Panel
          title={
            selected
              ? `Cálculo · ${selected.trabajador.nombre}`
              : 'Detalle de cálculo y pagos DEMO'
          }
          icon={ShieldCheck}
          tools={
            selected && (
              <Status tone={estadoPagoBadge(selected.estadoVisible).tone}>
                {estadoPagoBadge(selected.estadoVisible).label}
              </Status>
            )
          }
        >
          <div className="panel-body stack">
            {!selected ? (
              <EmptyState title="Selecciona un trabajador">
                Elige un trabajador de la tabla para revisar el cálculo, aprobar la estimación o registrar un pago DEMO.
              </EmptyState>
            ) : (
              <>
                <div className="finance-formula-box">
                  <div className="finance-formula-metric">
                    <span className="field-label-row">
                      <span>Horas validadas</span>
                      <FieldHint
                        text="Se multiplica horas validadas × tarifa DEMO por hora. Jornadas incompletas o sin validar no entran al cálculo."
                        label="Ayuda sobre cálculo de horas validadas"
                      />
                    </span>
                    <strong>{(selected.minutosValidados / 60).toFixed(2)} h</strong>
                  </div>
                  <div className="finance-formula-metric">
                    <span>Tarifa DEMO</span>
                    <strong>{soles(selected.tarifaHoraCentimos)}</strong>
                  </div>
                  <div className="finance-formula-metric">
                    <span>Pago bruto estimado</span>
                    <strong>{soles(selected.importeAutorizadoCentimos)}</strong>
                  </div>
                </div>
                <p className="small muted">
                  Cálculo ilustrativo: {(selected.minutosValidados / 60).toFixed(2)} h ×{' '}
                  {soles(selected.tarifaHoraCentimos)}/h ({selected.minutosValidados} min). Saldo pendiente:{' '}
                  <strong>{soles(selected.saldoPendienteCentimos)}</strong>.
                  {selected.actualizadoPorNombre &&
                    ` · Última acción: ${selected.actualizadoPorNombre} (${selected.actualizadoEn?.slice(0, 10)})`}
                </p>

                {selected.jornadasInconsistentes > 0 && (
                  <Callout
                    title={`Bloqueo: ${selected.jornadasInconsistentes} jornada(s) con inconsistencias`}
                    tone="warning"
                    icon={AlertTriangle}
                  >
                    No se puede revisar ni aprobar el cálculo mientras existan marcaciones incompletas o duplicadas sin validar. Resuélvelas en{' '}
                    <Link
                      className="text-link"
                      href={`/finanzas/asistencia?periodo=${encodeURIComponent(data.periodo)}`}
                    >
                      Paso 2 · Asistencia
                    </Link>
                    .
                  </Callout>
                )}

                {selected.minutosValidados === 0 && selected.jornadasInconsistentes === 0 && (
                  <Callout title="Aún sin horas validadas" tone="warning" icon={AlertTriangle}>
                    Valida al menos una jornada de este trabajador en Paso 2 · Asistencia para habilitar la revisión y pago.
                  </Callout>
                )}

                {(canManage || canReview) && (
                  <div className="actions">
                    {selected.estadoLiquidacion === 'pendiente' && (
                      <button
                        type="button"
                        className="button button--secondary"
                        disabled={
                          busy !== null ||
                          selected.jornadasInconsistentes > 0 ||
                          selected.minutosValidados === 0
                        }
                        onClick={() => void handleTransition(selected, 'revisar')}
                      >
                        <CheckCircle2 size={16} aria-hidden="true" />
                        Marcar como revisado
                      </button>
                    )}
                    {selected.estadoLiquidacion !== 'aprobado' && (
                      <button
                        type="button"
                        className="button button--primary"
                        disabled={
                          busy !== null ||
                          selected.jornadasInconsistentes > 0 ||
                          selected.minutosValidados === 0
                        }
                        onClick={() => void handleTransition(selected, 'aprobar')}
                      >
                        <ShieldCheck size={16} aria-hidden="true" />
                        Aprobar estimación DEMO
                      </button>
                    )}
                  </div>
                )}

                {canManage && selected.estadoLiquidacion === 'aprobado' && (
                  <form
                    className="stack"
                    onSubmit={handlePay}
                    onChange={() => {
                      payIdemRef.current = null;
                      setError(null);
                      setFeedback(null);
                    }}
                  >
                    <hr className="fin-divider" />
                    <strong className="small">Registrar pago parcial o total DEMO</strong>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="pay-fecha">Fecha de pago</label>
                        <input
                          id="pay-fecha"
                          type="date"
                          required
                          value={fechaPago}
                          onChange={(e) => setFechaPago(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="pay-monto">Monto (S/)</label>
                        <input
                          id="pay-monto"
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          value={monto}
                          onChange={(e) => setMonto(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="pay-ref">Referencia DEMO</label>
                        <input
                          id="pay-ref"
                          required
                          placeholder="Ej. PAGO-PER-001"
                          value={referencia}
                          onChange={(e) => setReferencia(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="pay-nota">Observación (opcional)</label>
                        <input
                          id="pay-nota"
                          placeholder="Ej. Adelanto quincenal"
                          value={nota}
                          onChange={(e) => setNota(e.target.value)}
                        />
                      </div>
                    </div>

                    <label className="small" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input
                        type="checkbox"
                        checked={ajusteAuditado}
                        onChange={(e) => setAjusteAuditado(e.target.checked)}
                      />
                      <span>Autorizar ajuste auditado si el monto supera el saldo pendiente</span>
                    </label>

                    {ajusteAuditado && (
                      <div className="field">
                        <label htmlFor="pay-motivo-adj">Motivo del ajuste auditado (obligatorio)</label>
                        <input
                          id="pay-motivo-adj"
                          required
                          value={motivoAjuste}
                          placeholder="Indica el sustento administrativo del excedente"
                          onChange={(e) => setMotivoAjuste(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="actions">
                      <button type="submit" className="button button--primary" disabled={busy !== null}>
                        <Wallet size={16} aria-hidden="true" />
                        {busy === 'pay' ? 'Registrando pago...' : 'Registrar pago DEMO'}
                      </button>
                    </div>
                  </form>
                )}

                {!canManage && !canReview && (
                  <Callout title="Modo supervisión (solo lectura)">
                    Tu perfil permite revisar estimaciones, pagos e historial sin aprobar ni registrar desembolsos.
                  </Callout>
                )}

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

                {selected.pagos.length > 0 && (
                  <div className="stack">
                    <hr className="fin-divider" />
                    <strong className="small">Pagos DEMO registrados ({selected.pagos.length})</strong>
                    <ul className="records">
                      {selected.pagos.map((p) => (
                        <li key={p.id}>
                          <div className="record-copy">
                            <strong className="code">
                              {p.referencia} · {p.fechaPago}
                            </strong>
                            <p>
                              {p.actorNombre}
                              {p.nota ? ` · ${p.nota}` : ''}
                              {p.ajusteAuditado ? ` · Ajuste: ${p.motivoAjuste}` : ''}
                            </p>
                          </div>
                          <Status tone="good">{soles(p.montoCentimos)}</Status>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selected.historial.length > 0 && (
                  <div className="stack">
                    <strong className="small">
                      <History size={14} style={{ display: 'inline', marginRight: '6px' }} />
                      Trazabilidad de liquidación
                    </strong>
                    <ul className="records">
                      {selected.historial.map((h, idx) => (
                        <li key={`${h.fecha}-${idx}`}>
                          <div className="record-copy">
                            <strong>{h.detalle}</strong>
                            <p>
                              {h.actorNombre} · {h.fecha.slice(0, 16).replace('T', ' ')}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
