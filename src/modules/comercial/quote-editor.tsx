'use client';

import Image from 'next/image';
import { ChevronDown, CircleAlert, ClipboardCheck, Coins, FileCheck2, Send, Settings2, Warehouse } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Callout, DataCells, PageHeading, Panel, Status } from '@/ui/primitives';
import { draft } from './demo';

const currency = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (cents: number) => 'US$ ' + currency.format(cents / 100);

export function QuoteEditor() {
  const [marginValue, setMargin] = useState('20.0');
  const [message, setMessage] = useState('');
  const margin = Number(marginValue);
  const validMargin = marginValue.trim() !== '' && Number.isFinite(margin) && margin >= 0 && margin <= 100;
  const unitCents = validMargin ? Math.round(draft.baseCents * (1 + margin / 100)) : null;

  function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const native = event.nativeEvent as SubmitEvent;
    const submitter = native.submitter as HTMLButtonElement | null;
    setMessage(submitter?.value === 'draft'
      ? 'Borrador simulado. Los cambios quedan en esta vista.'
      : 'Envío a revisión simulado. La versión de ejemplo sigue sin aprobación.');
  }

  return (
    <>
      <PageHeading title="Preparar cotización" eyebrow={draft.id} description={draft.company + ' · Operación de molienda'}>
        <Status tone="accent">Borrador</Status><span className="mono muted small">Versión {draft.version} · Sin aprobación</span>
      </PageHeading>
      <div className="stack">
        <Callout title="Revisión humana obligatoria" icon={CircleAlert}>
          La versión requiere aprobación de precio y fecha antes de publicarse al cliente.
        </Callout>
        <div className="columns columns--balanced">
          <div className="stack">
            <Panel title="Solicitud y componente" icon={Warehouse}>
              <div className="panel-body">
                <div className="quote-hero">
                  <Image src="/media/stitch/pieza-cotizacion.webp" alt="" fill sizes="(max-width: 980px) 100vw, 48vw" />
                  <Status tone="accent">{draft.part}</Status><h3>{draft.piece}</h3>
                </div>
                <DataCells items={[
                  { label: 'Cliente', value: draft.company },
                  { label: 'Cantidad solicitada', value: draft.quantity + ' unidades' },
                  { label: 'Plazo requerido', value: draft.days + ' días' },
                ]} />
              </div>
            </Panel>
            <Panel title="Antecedente seleccionado" icon={ClipboardCheck} tools={<Status>Selección manual</Status>}>
              <div className="panel-body stack">
                <p><strong className="code">NP-2048</strong> · Buje cónico de bronce, referencia de taller</p>
                <DataCells items={[
                  { label: 'Costo histórico', value: money(34_000), note: 'por unidad' },
                  { label: 'Tiempo por pieza', value: '4.8 h', note: 'mecanizado' },
                  { label: 'Origen', value: '2025-Q3', note: 'registro de ejemplo' },
                ]} />
              </div>
            </Panel>
            <Panel title="Estimación sugerida" icon={Coins} tools={<Status tone="warning">Preliminar</Status>}>
              <div className="panel-body stack">
                <DataCells items={[
                  { label: 'Costo base', value: money(draft.baseCents), note: 'por unidad' },
                  { label: 'Tiempo de taller', value: '58.0 h', note: 'lote completo' },
                ]} />
                <div>
                  <div className="section-heading"><strong>Desglose unitario</strong><span className="mono muted small">USD</span></div>
                  <div className="cost-chart" aria-hidden="true"><span /><span /><span /></div>
                  <ul className="cost-legend">
                    {draft.breakdown.map(({ label, cents }) => <li key={label}><span>{label}</span><strong>{money(cents)}</strong></li>)}
                  </ul>
                </div>
                <details className="accordion">
                  <summary><Settings2 size={16} aria-hidden="true" />Ver supuestos técnicos<ChevronDown size={17} aria-hidden="true" /></summary>
                  <div>Los importes de referencia contemplan material, horas de mecanizado y tratamiento. El especialista revisará la fecha, las cantidades y el costo vigente antes de aprobar.</div>
                </details>
              </div>
            </Panel>
            <Panel title="Ajuste por el especialista" icon={Settings2}>
              <div className="panel-body">
                <form id="quote-form" className="form-grid" method="post" onSubmit={simulate} onChange={() => setMessage('')}>
                  <div className="field"><label htmlFor="quote-margin">Margen sobre costo (%)</label><input id="quote-margin" type="number" min={0} max={100} step={0.1} required value={marginValue} onChange={(event) => setMargin(event.target.value)} /></div>
                  <div className="field"><label htmlFor="quote-price">Precio unitario preliminar</label><input id="quote-price" value={unitCents === null ? 'Pendiente' : money(unitCents)} readOnly /></div>
                  <div className="field"><label htmlFor="quote-date">Fecha propuesta</label><input id="quote-date" type="date" defaultValue="2026-12-18" required /></div>
                  <div className="field"><label htmlFor="quote-quantity">Cantidad</label><input id="quote-quantity" value={draft.quantity} readOnly /></div>
                  <div className="field field--wide"><label htmlFor="quote-notes">Observaciones para taller y calidad</label><textarea id="quote-notes" rows={3} defaultValue="Verificar la dureza y revisar el plano vigente antes de confirmar la estimación." /></div>
                </form>
              </div>
            </Panel>
          </div>
          <div className="quote-summary">
            <Panel title="Resumen de cotización" icon={FileCheck2} tools={<Status tone="accent">Borrador</Status>}>
              <div className="panel-body stack">
                <dl className="quote-breakdown">
                  <div><dt>Costo base del lote</dt><dd>{money(draft.baseCents * draft.quantity)}</dd></div>
                  <div><dt>Margen sobre costo</dt><dd>{validMargin ? margin + '%' : 'Pendiente'}</dd></div>
                  <div><dt>Importe por unidad</dt><dd>{unitCents === null ? 'Pendiente' : money(unitCents)}</dd></div>
                </dl>
                <div className="quote-total" aria-live="polite">
                  <span>Total propuesto · {draft.quantity} unidades</span>
                  <strong>{unitCents === null ? 'Pendiente' : money(unitCents * draft.quantity)}</strong>
                </div>
                <button type="submit" form="quote-form" className="button button--primary" value="review"><Send size={17} aria-hidden="true" />Enviar a revisión</button>
                <button type="submit" form="quote-form" className="button button--secondary" value="draft">Guardar borrador</button>
                <p className="small muted" role="status">{message || 'Vista previa con datos de ejemplo'}</p>
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}
