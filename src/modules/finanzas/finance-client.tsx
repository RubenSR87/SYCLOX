'use client';

import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Receipt,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { LabelWithHint } from '@/ui/field-hint';
import { Callout, DataCells, EmptyState, Panel, RowLink, Status } from '@/ui/primitives';
import type { MovimientoFinancieroDemoRecord } from '@/server/db/types';
import { soles } from './finance-demo';

export interface FinanzasSummaryData {
  items: MovimientoFinancieroDemoRecord[];
  porCobrar: number;
  porPagar: number;
  cobrados: number;
  pagadosProveedores: number;
  pendientes: number;
}

export function FinanceClient({
  initialData,
  filters,
  canManage,
}: {
  initialData: FinanzasSummaryData;
  filters: { tipo: string; estado: string; q: string };
  canManage: boolean;
}) {
  const router = useRouter();
  const [data, setData] = useState<FinanzasSummaryData>(initialData);

  // Formulario de creación DEMO (debajo de la tabla para mantener KPIs + tabla limpios)
  const [tipo, setTipo] = useState<'cobro' | 'pago'>('cobro');
  const [estado, setEstado] = useState<'pendiente' | 'registrado'>('pendiente');
  const [tercero, setTercero] = useState('');
  const [documento, setDocumento] = useState('');
  const [concepto, setConcepto] = useState('');
  const [importe, setImporte] = useState('');
  const [fecha, setFecha] = useState('2026-12-05');
  const [vence, setVence] = useState('2026-12-20');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const idemRef = useRef<string | null>(null);

  async function reloadCurrentFilters() {
    const qs = new URLSearchParams();
    if (filters.tipo) qs.set('tipo', filters.tipo);
    if (filters.estado) qs.set('estado', filters.estado);
    if (filters.q) qs.set('q', filters.q);
    const res = await fetch(`/api/v1/finanzas/movimientos?${qs.toString()}`, { cache: 'no-store' });
    const body = (await res.json().catch(() => ({}))) as { data?: FinanzasSummaryData; detail?: string };
    if (res.ok && body.data) {
      setData(body.data);
    }
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    if (!canManage) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    if (!idemRef.current) idemRef.current = crypto.randomUUID();

    try {
      const res = await fetch('/api/v1/finanzas/movimientos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idemRef.current,
        },
        body: JSON.stringify({
          tipo,
          estado,
          tercero,
          documento,
          concepto,
          importe,
          fecha,
          vence,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        data?: MovimientoFinancieroDemoRecord;
        detail?: string;
      };
      if (!res.ok) {
        setError(body.detail ?? 'No se pudo registrar el movimiento financiero DEMO.');
        return;
      }

      idemRef.current = null;
      setTercero('');
      setDocumento('');
      setConcepto('');
      setImporte('');
      setFeedback(`Movimiento ${body.data?.documento ?? ''} guardado en Finanzas DEMO.`);
      await reloadCurrentFilters();
      router.refresh();
    } catch {
      setError('Error de red al guardar el movimiento financiero.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel-stack">
      <Panel title="Resumen de cuentas por cobrar y pagar" icon={Wallet}>
        <div className="panel-body">
          <DataCells
            items={[
              {
                label: 'Por cobrar',
                value: soles(data.porCobrar),
                note: 'Clientes con saldo pendiente',
              },
              {
                label: 'Por pagar',
                value: soles(data.porPagar),
                note: 'Proveedores y talleres externos',
              },
              {
                label: 'Cobrados',
                value: soles(data.cobrados),
                note: 'Ingresos confirmados DEMO',
              },
              {
                label: 'Pendientes',
                value: data.pendientes,
                note: `${data.items.length} movimiento(s) visibles`,
              },
            ]}
          />
        </div>
      </Panel>

      <Panel
        title="Movimientos financieros DEMO"
        icon={Receipt}
        tools={
          <span className="muted" style={{ fontSize: '0.82rem' }}>
            {data.items.length} registro(s)
          </span>
        }
      >
        <div className="panel-body">
          <form method="get" action="/finanzas" className="filter-form">
            <label className="field">
              <span>Tipo</span>
              <select name="tipo" defaultValue={filters.tipo}>
                <option value="">Todos</option>
                <option value="cobro">Cobros (clientes)</option>
                <option value="pago">Pagos (proveedores)</option>
              </select>
            </label>

            <label className="field">
              <span>Estado</span>
              <select name="estado" defaultValue={filters.estado}>
                <option value="">Todos</option>
                <option value="pendiente">Pendiente</option>
                <option value="registrado">Registrado</option>
              </select>
            </label>

            <label className="field">
              <span>Buscar tercero, documento o concepto</span>
              <input
                name="q"
                defaultValue={filters.q}
                placeholder="Ej. Prisma, B001, servicio..."
              />
            </label>

            <div className="actions">
              <button type="submit" className="button button--primary">
                Filtrar
              </button>
              {(filters.tipo || filters.estado || filters.q) && (
                <Link href="/finanzas" className="button button--secondary">
                  Limpiar
                </Link>
              )}
            </div>
          </form>
        </div>

        {data.items.length === 0 ? (
          <div className="panel-body">
            <EmptyState title="Sin movimientos con ese filtro">
              Ajusta el tipo, estado o término de búsqueda, o registra un nuevo movimiento DEMO abajo.
            </EmptyState>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Documento</th>
                  <th>Tercero y concepto</th>
                  <th className="num">Importe</th>
                  <th>Vence</th>
                  <th>Estado</th>
                  <th className="num">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((mov) => (
                  <tr key={mov.id}>
                    <td>
                      <Status tone={mov.tipo === 'cobro' ? 'accent' : 'neutral'}>
                        {mov.tipo === 'cobro' ? (
                          <span className="inline-flex items-center gap-1">
                            <ArrowDownLeft size={13} aria-hidden="true" />
                            Cobro
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <ArrowUpRight size={13} aria-hidden="true" />
                            Pago prov.
                          </span>
                        )}
                      </Status>
                    </td>
                    <td>
                      <Link href={`/finanzas/${mov.id}`} className="code">
                        {mov.documento}
                      </Link>
                    </td>
                    <td>
                      <Link href={`/finanzas/${mov.id}`}>
                        <strong>{mov.tercero}</strong>
                      </Link>
                      <div className="cell-note">{mov.concepto}</div>
                    </td>
                    <td className="num">
                      <strong>{soles(mov.centimos)}</strong>
                    </td>
                    <td>{mov.vence}</td>
                    <td>
                      <Status tone={mov.estado === 'registrado' ? 'good' : 'warning'}>
                        {mov.estado === 'registrado' ? 'Registrado' : 'Pendiente'}
                      </Status>
                    </td>
                    <td className="num">
                      <RowLink
                        href={`/finanzas/${mov.id}`}
                        label={`Abrir detalle de ${mov.documento}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Callout title="Separación contable respecto a Pagos al personal" tone="neutral">
        Esta vista gestiona exclusivamente <strong>cuentas por cobrar a clientes y cuentas por pagar a proveedores</strong>. Los cálculos de horas validadas y pagos al personal se administran por separado en{' '}
        <Link href="/finanzas/pagos-personal">
          <strong>Paso 03 · Pagos al personal</strong>
        </Link>
        .
      </Callout>

      {error && (
        <Callout title="Error al registrar movimiento" tone="danger" icon={AlertTriangle}>
          {error}
        </Callout>
      )}
      {feedback && (
        <Callout title="Movimiento guardado" tone="good" icon={CheckCircle2}>
          {feedback}
        </Callout>
      )}

      {canManage ? (
        <Panel title="Registrar movimiento DEMO (cobro o pago a proveedor)" icon={Plus}>
          <form onSubmit={handleCreate} className="panel-body stack-form">
            <div className="form-grid">
              <div className="field">
                <LabelWithHint
                  htmlFor="fin-tipo-mov"
                  label="Tipo de movimiento"
                  hint="Gestiona cobros a clientes o pagos a proveedores; los haberes del personal se administran en Paso 3."
                />
                <select
                  id="fin-tipo-mov"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as 'cobro' | 'pago')}
                  disabled={busy}
                >
                  <option value="cobro">Cuenta por cobrar (cliente)</option>
                  <option value="pago">Cuenta por pagar (proveedor)</option>
                </select>
              </div>

              <label className="field">
                <span>Estado inicial</span>
                <select
                  value={estado}
                  onChange={(e) => setEstado(e.target.value as 'pendiente' | 'registrado')}
                  disabled={busy}
                >
                  <option value="pendiente">Pendiente</option>
                  <option value="registrado">Registrado</option>
                </select>
              </label>

              <label className="field">
                <span>Cliente o proveedor</span>
                <input
                  value={tercero}
                  onChange={(e) => setTercero(e.target.value)}
                  placeholder="Ej. Aceros Andinos DEMO"
                  required
                  maxLength={120}
                  disabled={busy}
                />
              </label>

              <label className="field">
                <span>Documento DEMO</span>
                <input
                  value={documento}
                  onChange={(e) => setDocumento(e.target.value)}
                  placeholder="Ej. F001-0098"
                  required
                  maxLength={40}
                  disabled={busy}
                />
              </label>

              <label className="field">
                <span>Importe (S/)</span>
                <input
                  value={importe}
                  onChange={(e) => setImporte(e.target.value)}
                  placeholder="Ej. 450.00"
                  required
                  inputMode="decimal"
                  disabled={busy}
                />
              </label>

              <label className="field">
                <span>Fecha de emisión</span>
                <input
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  required
                  disabled={busy}
                />
              </label>

              <label className="field">
                <span>Fecha de vencimiento</span>
                <input
                  type="date"
                  value={vence}
                  onChange={(e) => setVence(e.target.value)}
                  required
                  disabled={busy}
                />
              </label>

              <label className="field field--full">
                <span>Concepto</span>
                <input
                  value={concepto}
                  onChange={(e) => setConcepto(e.target.value)}
                  placeholder="Ej. Servicio de corte o compra de consumibles DEMO"
                  required
                  maxLength={160}
                  disabled={busy}
                />
              </label>
            </div>

            <div className="actions">
              <button type="submit" className="button button--primary" disabled={busy}>
                <Plus size={16} aria-hidden="true" />
                {busy ? 'Guardando...' : 'Guardar movimiento DEMO'}
              </button>
            </div>
          </form>
        </Panel>
      ) : (
        <Callout title="Modo solo lectura (supervisión)" tone="neutral">
          Tu perfil puede revisar las cuentas por cobrar y pagar y consultar cada documento, pero solo Administración (Jhuliana) puede crear o modificar movimientos DEMO.
        </Callout>
      )}
    </div>
  );
}
