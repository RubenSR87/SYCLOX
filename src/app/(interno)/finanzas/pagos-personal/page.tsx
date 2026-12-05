import { buildFinanceFlowSteps } from '@/modules/flujo/workflow-config';
import { listarPagosPersonalPeriodo } from '@/modules/finanzas/admin-finance-service';
import { PayrollClient } from '@/modules/finanzas/payroll-client';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { PageHeading } from '@/ui/primitives';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/finanzas/pagos-personal');
  const params = await searchParams;
  const periodo = queryValue(params.periodo) || '2026-12';
  const data = await listarPagosPersonalPeriodo(actor, periodo);
  const flow = buildFinanceFlowSteps({
    activeStepId: 'pagos',
    permisos: actor.permisos,
  });

  return (
    <>
      <PageHeading
        title="Pagos al personal"
        eyebrow="Administración y Finanzas · DEMO"
        description="Calcula estimaciones sobre horas validadas, aprueba y registra pagos parciales o totales DEMO."
      />
      <FlowStepper
        eyebrow="Flujo de Administración y Finanzas"
        title="Paso 3 · Cálculo, aprobación y registro de pagos DEMO"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
      <PayrollClient
        initialData={data}
        canManage={hasPermission(actor, 'finanzas.demo.administrar')}
        canReview={hasPermission(actor, 'asistencia.demo.revisar')}
      />
    </>
  );
}
