import { ArrowLeft, Boxes, ChevronDown } from 'lucide-react';
import { ButtonLink, PageHeading, Panel } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';
import type { DemoPart } from './demo';

export function PartForm({ part }: { part?: DemoPart }) {
  return (
    <>
      <PageHeading title={part ? 'Editar componente' : 'Registrar componente'} eyebrow="DEMO · Sin guardado"
        description="Prepara una ficha de ejemplo. Los datos y adjuntos de esta vista no se guardan.">
        <ButtonLink href={part ? '/catalogo/' + part.id : '/catalogo'} icon={ArrowLeft}>Volver</ButtonLink>
      </PageHeading>
      <Panel title="Datos del componente" icon={Boxes}>
        <div className="panel-body">
          <PreviewForm action={part ? 'Simular actualización' : 'Simular registro'} fields={[
            { name: 'parte', label: 'Número de parte', initial: part?.id, required: true },
            { name: 'material', label: 'Material base', initial: part?.material, required: true },
            { name: 'proceso', label: 'Proceso principal', initial: part?.process, required: true },
            { name: 'revision', label: 'Revisión vigente', initial: part?.revision },
            { name: 'dimensiones', label: 'Dimensiones y unidades', hint: 'Ej. Ø185 × 210 mm' },
            { name: 'plano', label: 'Plano vigente', kind: 'file', accept: '.pdf,.png,.jpg,.jpeg' },
            { name: 'descripcion', label: 'Descripción técnica', kind: 'textarea', initial: part?.description, required: true },
          ]}>
            <details className="accordion"><summary>Validaciones previstas <ChevronDown size={17} aria-hidden="true" /></summary><div>El número de parte deberá ser único según el alcance acordado. Los adjuntos estarán sujetos a las restricciones de formato, tamaño y permiso.</div></details>
          </PreviewForm>
        </div>
      </Panel>
    </>
  );
}
