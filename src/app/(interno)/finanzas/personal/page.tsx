import { buildFinanceFlowSteps } from '@/modules/flujo/workflow-config';
import { listarPersonalAdmin } from '@/modules/finanzas/admin-finance-service';
import { PersonnelClient } from '@/modules/finanzas/personnel-client';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { PageHeading } from '@/ui/primitives';

export const dynamic = 'force-dynamic';

export default async function FinancePersonnelPage() {
  const actor = await requireInternalPageAccess('/finanzas/personal');
  const data = await listarPersonalAdmin(actor);
  const flow = buildFinanceFlowSteps({
    activeStepId: 'personal',
    permisos: actor.permisos,
  });

  return (
    <>
      <PageHeading
        title="Gestión de personal"
        eyebrow="Administración y Finanzas · DEMO"
        description="Registra trabajadores, asigna área y tarifa horaria DEMO y conserva su historial."
      />
      <FlowStepper
        eyebrow="Flujo de Administración y Finanzas"
        title="Paso 1 · Personal, Asistencia, Pagos y Finanzas"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
      <PersonnelClient
        initialItems={data.items}
        initialAreas={data.areas}
        initialTotales={data.totales}
        canManage={hasPermission(actor, 'finanzas.demo.administrar')}
      />
    </>
  );
}
