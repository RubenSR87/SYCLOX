import { ArrowLeft, CalendarClock, ClipboardList, FileCheck2, Plus, Wrench } from 'lucide-react';
import { ButtonLink, Callout, DataCells, PageHeading, Panel, RowLink, Status } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';

export const postSaleExampleId = 'REP-0052';

export function PostSaleList() {
  return (
    <>
      <PageHeading title="Seguimiento posventa" description="Consulta reportes de desempeño, incidencias y evaluaciones técnicas.">
        <ButtonLink href="/posventa/nuevo" icon={Plus} variant="primary">Registrar reporte</ButtonLink>
      </PageHeading>
      <Panel title="Reportes por evaluar" icon={Wrench}>
        <ul className="records">
          <li>
            <div className="record-copy"><strong className="code">{postSaleExampleId}</strong><p>Desgaste reportado · NP-2048 · Datos de cliente</p></div>
            <div className="record-actions"><Status tone="warning">Pendiente</Status><RowLink href={'/posventa/' + postSaleExampleId} label="Abrir reporte de desgaste" /></div>
          </li>
        </ul>
      </Panel>
    </>
  );
}

export function PostSaleDetail() {
  return (
    <>
      <PageHeading title="Evaluación del reporte" eyebrow={postSaleExampleId} description="Revisa la información de campo antes de emitir una conclusión.">
        <ButtonLink href="/posventa" icon={ArrowLeft}>Posventa</ButtonLink>
      </PageHeading>
      <div className="columns">
        <Panel title="Reporte original" icon={ClipboardList} tools={<Status tone="warning">Pendiente de validación</Status>}>
          <div className="panel-body stack">
            <DataCells items={[
              { label: 'Origen', value: 'Cliente' },
              { label: 'Pieza', value: 'NP-2048' },
              { label: 'Horas de uso', value: 'No disponibles' },
            ]} />
            <p>Se reportó desgaste durante una parada programada. La revisión técnica debe verificar la pieza y las condiciones de operación.</p>
            <Callout title="Evidencia pendiente" tone="neutral">El registro original conserva su fuente y estado. Una evaluación posterior se registra por separado.</Callout>
          </div>
        </Panel>
        <Panel title="Evaluación y recomendación" icon={FileCheck2}>
          <div className="panel-body">
            <PreviewForm action="Simular evaluación" fields={[
              { name: 'eval-resultado', label: 'Resultado', kind: 'select', options: ['Validado', 'Observado', 'Rechazado', 'Solicitar aclaración'], required: true },
              { name: 'eval-fecha', label: 'Fecha', kind: 'date', required: true },
              { name: 'eval-conclusion', label: 'Conclusión y motivo', kind: 'textarea', required: true },
              { name: 'eval-recomendacion', label: 'Recomendación técnica', kind: 'textarea' },
            ]} />
          </div>
        </Panel>
      </div>
    </>
  );
}

export function PostSaleForm() {
  return (
    <>
      <PageHeading title="Registrar información de campo" description="Conserva la fuente y vincula el cliente, pedido o componente cuando estén identificados.">
        <ButtonLink href="/posventa" icon={ArrowLeft}>Posventa</ButtonLink>
      </PageHeading>
      <Panel title="Datos reportados" icon={CalendarClock}>
        <div className="panel-body">
          <PreviewForm action="Simular reporte" fields={[
            { name: 'post-fuente', label: 'Fuente del reporte', kind: 'select', options: ['Portal cliente', 'Correo', 'Comunicación de campo'], required: true },
            { name: 'post-cliente', label: 'Empresa cliente' },
            { name: 'post-referencia', label: 'Pedido o componente vinculado', hint: 'Si falta la referencia, queda pendiente de vinculación.' },
            { name: 'post-fecha', label: 'Fecha del registro', kind: 'date', required: true },
            { name: 'post-horas', label: 'Horas de uso', kind: 'number', min: 0, hint: 'Deja en blanco si no se conocen.' },
            { name: 'post-evidencia', label: 'Evidencia (opcional)', kind: 'file', accept: '.pdf,.png,.jpg,.jpeg' },
            { name: 'post-observacion', label: 'Observaciones de campo', kind: 'textarea', required: true },
          ]} />
        </div>
      </Panel>
    </>
  );
}
