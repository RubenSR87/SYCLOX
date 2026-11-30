import { AlertTriangle, ArrowLeft, FileCheck2, Plus, ShieldCheck } from 'lucide-react';
import { ButtonLink, Callout, DataCells, EmptyState, PageHeading, Panel, RowLink, Status } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';
import { orders, type DemoOrder } from '@/modules/produccion/demo';

const inspections = {
  'OP-1052': { id: 'QA-0988', status: 'Conforme', certificate: 'Pendiente de adjuntar', note: 'Conformidad dimensional del lote inspeccionado.', blocked: false },
  'OP-1054': { id: 'QA-0991', status: 'No conforme', certificate: 'Pendiente de adjuntar', note: 'Se requiere verificar el acabado antes de autorizar la entrega.', blocked: true },
};

export function QualityList() {
  return (
    <>
      <PageHeading title="Control de calidad" description="Consulta inspecciones, certificados y condiciones de liberación.">
        <ButtonLink href="/calidad/inspecciones/nueva" icon={Plus} variant="primary">Registrar inspección</ButtonLink>
      </PageHeading>
      <Panel title="Inspecciones registradas" icon={ShieldCheck}>
        <ul className="records">
          {Object.entries(inspections).map(([order, inspection]) => (
            <li key={order}>
              <div className="record-copy"><strong className="code">{inspection.id} · {order}</strong><p>{inspection.note}</p></div>
              <div className="record-actions"><Status tone={inspection.blocked ? 'danger' : 'good'}>{inspection.status}</Status><RowLink href={'/calidad/' + order} label={'Ver calidad para ' + order} /></div>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

export function QualityDetail({ order }: { order: DemoOrder }) {
  const inspection = Object.entries(inspections).find(([id]) => id === order.id)?.[1];
  return (
    <>
      <PageHeading title="Trazabilidad de calidad" eyebrow={order.id} description={order.piece}>
        <ButtonLink href={'/produccion/' + order.id} icon={ArrowLeft}>Volver a la orden</ButtonLink>
      </PageHeading>
      <div className="stack">
        {inspection?.blocked && <Callout title="Entrega bloqueada en el escenario de ejemplo" icon={AlertTriangle} tone="danger">La no conformidad requiere regularización autorizada.</Callout>}
        <Panel title="Inspección y evidencia" icon={FileCheck2}>
          {inspection ? <div className="panel-body stack">
            <DataCells items={[{ label: 'Inspección', value: inspection.id }, { label: 'Resultado', value: inspection.status }, { label: 'Certificado', value: inspection.certificate }]} />
            <p>{inspection.note}</p>
          </div> : <EmptyState title="Sin inspecciones registradas">La orden de ejemplo todavía no tiene eventos de calidad disponibles.</EmptyState>}
        </Panel>
      </div>
    </>
  );
}

export function NewInspection() {
  return (
    <>
      <PageHeading title="Registrar inspección" description="Asocia el control al componente u orden que corresponde.">
        <ButtonLink href="/calidad" icon={ArrowLeft}>Control de calidad</ButtonLink>
      </PageHeading>
      <Panel title="Resultado y certificado" icon={ShieldCheck}>
        <div className="panel-body">
          <PreviewForm action="Simular inspección" fields={[
            { name: 'qa-orden', label: 'Orden asociada', kind: 'select', options: orders.map(({ id }) => id) },
            { name: 'qa-componente', label: 'Componente asociado' },
            { name: 'qa-fecha', label: 'Fecha de inspección', kind: 'date', required: true },
            { name: 'qa-resultado', label: 'Resultado', kind: 'select', options: ['Conforme', 'Observada', 'No conforme'], required: true },
            { name: 'qa-certificado', label: 'Certificado (si está disponible)', kind: 'file', accept: '.pdf,.png,.jpg,.jpeg' },
            { name: 'qa-observacion', label: 'Observaciones', kind: 'textarea', required: true },
          ]} />
        </div>
      </Panel>
    </>
  );
}
