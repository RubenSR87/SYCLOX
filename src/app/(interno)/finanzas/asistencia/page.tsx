import { buildFinanceFlowSteps } from '@/modules/flujo/workflow-config';
import { consultarAsistenciaPeriodo } from '@/modules/finanzas/admin-finance-service';
import { AttendancePanel } from '@/modules/finanzas/attendance-panel';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { PageHeading } from '@/ui/primitives';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/finanzas/asistencia');
  const params = await searchParams;
  const periodo = queryValue(params.periodo) || '2026-12';
  const data = await consultarAsistenciaPeriodo(actor, periodo);
  const flow = buildFinanceFlowSteps({
    activeStepId: 'asistencia',
    permisos: actor.permisos,
  });

  return (
    <>
      <PageHeading
        title="Asistencia y conciliación"
        eyebrow="Administración y Finanzas · DEMO"
        description="Registra marcaciones manuales, resuelve duplicados o faltantes y valida las horas computables."
      />
      <FlowStepper
        eyebrow="Flujo de Administración y Finanzas"
        title="Paso 2 · De marcaciones a horas validadas"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
      <AttendancePanel
        initialData={data}
        canReview={hasPermission(actor, 'asistencia.demo.revisar')}
      />
    </>
  );
}
