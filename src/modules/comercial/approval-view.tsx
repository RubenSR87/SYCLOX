import Link from 'next/link';
import { ArrowLeft, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { ButtonLink, Callout, PageHeading, Panel, RowLink, Status } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';
import { draft } from './demo';

export function ApprovalQueue() {
  return (
    <>
      <PageHeading title="Bandeja de aprobaciones" description="Selecciona una versión para revisar importe, advertencias y fecha de entrega." />
      <Panel title="Versiones para revisión" icon={ClipboardCheck}>
        <ul className="records">
          <li>
            <div className="record-copy"><strong className="code">{draft.id} · Versión {draft.version}</strong><p>{draft.piece}</p></div>
            <div className="record-actions">
              <Status tone="accent">Revisión de ejemplo</Status>
              <RowLink href={'/comercial/aprobaciones?version=' + draft.version} label="Abrir revisión de ejemplo" />
            </div>
          </li>
        </ul>
      </Panel>
    </>
  );
}

export function ApprovalView() {
  return (
    <>
      <PageHeading title="Revisión y publicación" description="Consulta la versión, el precio, los supuestos y la fecha propuesta antes de decidir.">
        <ButtonLink href="/comercial/aprobaciones" icon={ArrowLeft}>Bandeja de aprobaciones</ButtonLink>
      </PageHeading>
      <div className="columns">
        <Panel title="Decisión comercial" icon={ClipboardCheck} tools={<Status tone="accent">Vista previa</Status>}>
          <div className="panel-body stack">
            <Link className="text-link code" href={'/comercial/cotizaciones/' + draft.id}>{draft.id} · Versión {draft.version}</Link>
            <PreviewForm action="Simular revisión" fields={[
              { name: 'revision-decision', label: 'Decisión', kind: 'select', options: ['Aprobar', 'Observar', 'Rechazar'], required: true },
              { name: 'revision-fecha', label: 'Fecha prevista revisada', kind: 'date' },
              { name: 'revision-motivo', label: 'Observación o motivo', kind: 'textarea' },
            ]} />
          </div>
        </Panel>
        <Panel title="Publicación al cliente" icon={ShieldCheck}>
          <div className="panel-body">
            <Callout title="Pendiente de aprobación" icon={ShieldCheck}>
              El importe y la fecha se publican al aprobar la versión exacta. Una modificación requiere una nueva revisión.
            </Callout>
          </div>
        </Panel>
      </div>
    </>
  );
}
