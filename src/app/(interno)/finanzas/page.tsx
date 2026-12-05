import { FinanceClient } from '@/modules/finanzas/finance-client';
import { listarMovimientosFinanzas } from '@/modules/finanzas/admin-finance-service';
import { buildFinanceFlowSteps } from '@/modules/flujo/workflow-config';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { PageHeading } from '@/ui/primitives';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/finanzas');
  const params = await searchParams;
  const tipo = queryValue(params.tipo);
  const estado = queryValue(params.estado);
  const q = queryValue(params.q);

  const data = await listarMovimientosFinanzas(actor, { tipo, estado, q });
  const flow = buildFinanceFlowSteps({
    activeStepId: 'finanzas',
    permisos: actor.permisos,
  });

  return (
    <>
      <PageHeading
        title="Finanzas"
        eyebrow="Administración y Finanzas · DEMO"
        description="Cuentas por cobrar a clientes y cuentas por pagar a proveedores con registro y seguimiento persistente en DEMO."
      />
      <FlowStepper
        eyebrow="Flujo de Administración y Finanzas"
        title="Paso 4 · Cuentas por cobrar y por pagar a proveedores"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
      <FinanceClient
        key={`${tipo}|${estado}|${q}|${data.items.length}|${data.porCobrar}|${data.porPagar}|${data.cobrados}`}
        initialData={data}
        filters={{ tipo, estado, q }}
        canManage={hasPermission(actor, 'finanzas.demo.administrar')}
      />
    </>
  );
}
