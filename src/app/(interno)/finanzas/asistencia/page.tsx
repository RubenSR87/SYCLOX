import { buildFinanceFlowSteps } from '@/modules/flujo/workflow-config';
import { AttendancePanel } from '@/modules/finanzas/attendance-panel';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { ButtonLink, PageHeading } from '@/ui/primitives';

export default async function AttendancePage() {
  const actor = await requireInternalPageAccess('/finanzas');
  const flow = buildFinanceFlowSteps({
    activeStepId: 'asistencia',
    permisos: actor.permisos,
  });

  return <>
    <PageHeading title="Asistencia y estimación de pagos" eyebrow="DEMO · Personal ficticio">
      <ButtonLink href="/finanzas">Volver a Finanzas</ButtonLink>
    </PageHeading>
    <FlowStepper
      eyebrow="Flujo de Administración y Finanzas"
      title="Finanzas y Asistencia"
      steps={flow.steps}
      previous={flow.previous}
      next={flow.next}
      compact
    />
    <AttendancePanel canReview={actor.permisos.includes('asistencia.demo.revisar')} />
  </>;
}
