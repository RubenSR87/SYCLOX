import { buildOperationalStageFlow } from '@/modules/flujo/workflow-config';
import { ImportForm } from '@/modules/materiales/import-form';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { ButtonLink, PageHeading, Panel } from '@/ui/primitives';

export default async function ImportsPage() {
  const actor = await requireInternalPageAccess('/materiales/importaciones');
  const flow = buildOperationalStageFlow({
    activeStageId: 'materiales',
    permisos: actor.permisos,
  });

  return <>
    <PageHeading title="Importar consumos" description="La vista previa no registra movimientos. Solo la confirmación crea consumos.">
      <ButtonLink href="/materiales">Volver a Materiales</ButtonLink>
    </PageHeading>
    {flow.steps.length > 0 && (
      <FlowStepper
        eyebrow="Flujo operativo HANEX"
        title="Importación masiva en Materiales"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
    )}
    <Panel title="Archivo y correspondencia"><ImportForm /></Panel>
  </>;
}
