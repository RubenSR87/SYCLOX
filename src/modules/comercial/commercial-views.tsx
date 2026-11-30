import Link from 'next/link';
import { ArrowLeft, FileCheck2, FileText, Plus, ReceiptText } from 'lucide-react';
import { ButtonLink, DataCells, PageHeading, Panel, RowLink, Status } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';
import { draft, requestExample } from './demo';

export function CommercialHome() {
  return (
    <>
      <PageHeading title="Comercial" description="Organiza solicitudes, cotizaciones y revisiones.">
        <ButtonLink href="/comercial/cotizaciones/nueva" variant="primary" icon={Plus}>Nueva cotización</ButtonLink>
      </PageHeading>
      <div className="report-grid">
        <Link className="module-card" href="/comercial/solicitudes"><FileText size={21} /><h2>Solicitudes</h2><p>Consulta requerimientos recibidos desde el portal.</p></Link>
        <Link className="module-card" href="/comercial/cotizaciones"><ReceiptText size={21} /><h2>Cotizaciones</h2><p>Prepara cálculos, supuestos y versiones de borrador.</p></Link>
        <Link className="module-card" href="/comercial/aprobaciones"><FileCheck2 size={21} /><h2>Aprobaciones</h2><p>Revisa decisiones y prepara la versión para publicación.</p></Link>
      </div>
    </>
  );
}

export function QuoteList() {
  return (
    <>
      <PageHeading title="Cotizaciones" description="Consulta las propuestas internas y el estado de su versión.">
        <ButtonLink href="/comercial/cotizaciones/nueva" variant="primary" icon={Plus}>Nueva cotización</ButtonLink>
      </PageHeading>
      <Panel title="Cotizaciones internas" icon={ReceiptText}>
        <ul className="records">
          <li>
            <div className="record-copy"><strong className="code">{draft.id}</strong><p>{draft.piece} · {draft.company}</p></div>
            <div className="record-actions"><Status tone="accent">Borrador</Status><RowLink href={'/comercial/cotizaciones/' + draft.id} label={'Abrir ' + draft.id} /></div>
          </li>
        </ul>
      </Panel>
    </>
  );
}

export function QuoteDraftForm({ part = '', request = '' }: { part?: string; request?: string }) {
  return (
    <>
      <PageHeading title="Nueva cotización" description="Selecciona el requerimiento o el componente que estimarás.">
        <ButtonLink href="/comercial/cotizaciones" icon={ArrowLeft}>Cotizaciones</ButtonLink>
      </PageHeading>
      <Panel title="Datos de partida" icon={ReceiptText}>
        <div className="panel-body stack">
          <PreviewForm action="Simular borrador" fields={[
            { name: 'cot-parte', label: 'Componente', initial: part, required: true },
            { name: 'cot-solicitud', label: 'Solicitud de origen', initial: request },
            { name: 'cot-cantidad', label: 'Cantidad', kind: 'number', min: 1, required: true },
            { name: 'cot-ref', label: 'Referencia manual de EMITE', hint: 'Opcional cuando se dispone de un identificador verificado.' },
            { name: 'cot-observacion', label: 'Supuestos iniciales', kind: 'textarea' },
          ]} />
          <div><ButtonLink href={'/comercial/cotizaciones/' + draft.id} icon={ReceiptText}>Abrir cotizador de ejemplo</ButtonLink></div>
        </div>
      </Panel>
    </>
  );
}

export function RequestList() {
  return (
    <>
      <PageHeading title="Solicitudes recibidas" description="Bandeja del equipo comercial para revisar requerimientos del cliente." />
      <Panel title="Solicitudes de cotización" icon={FileText}>
        <ul className="records">
          <li>
            <div className="record-copy"><strong className="code">{requestExample.id}</strong><p>{requestExample.title} · {requestExample.company}</p></div>
            <div className="record-actions"><Status>Recibida</Status><RowLink href={'/comercial/solicitudes/' + requestExample.id} label="Ver solicitud recibida" /></div>
          </li>
        </ul>
      </Panel>
    </>
  );
}

export function RequestDetail() {
  return (
    <>
      <PageHeading title={requestExample.title} eyebrow={requestExample.id} description={requestExample.description}>
        <ButtonLink href="/comercial/solicitudes" icon={ArrowLeft}>Bandeja</ButtonLink>
        <ButtonLink href={'/comercial/cotizaciones/nueva?solicitud=' + requestExample.id} variant="primary" icon={Plus}>Preparar cotización</ButtonLink>
      </PageHeading>
      <Panel title="Requerimiento del cliente" icon={FileText}>
        <div className="panel-body"><DataCells items={[
          { label: 'Empresa', value: requestExample.company },
          { label: 'Cantidad', value: requestExample.quantity + ' unidades' },
          { label: 'Documento', value: 'Por adjuntar' },
        ]} /></div>
      </Panel>
    </>
  );
}
