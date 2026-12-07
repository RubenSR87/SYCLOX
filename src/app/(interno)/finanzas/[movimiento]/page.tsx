import { notFound } from 'next/navigation';
import { obtenerMovimientoFinanzas } from '@/modules/finanzas/admin-finance-service';
import { FinanceDetailClient } from '@/modules/finanzas/finance-detail-client';
import { buildFinanceFlowSteps } from '@/modules/flujo/workflow-config';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';
import { FlowStepper } from '@/ui/flow-stepper';
import { PageHeading } from '@/ui/primitives';

export const dynamic = 'force-dynamic';

export default async function FinanceDetailPage({
  params,
}: {
  params: Promise<{ movimiento: string }>;
}) {
  const actor = await requireInternalPageAccess('/finanzas');
  const { movimiento } = await params;

  let item;
  try {
    item = await obtenerMovimientoFinanzas(actor, movimiento);
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  const flow = buildFinanceFlowSteps({
    activeStepId: 'finanzas',
    permisos: actor.permisos,
    movimientoDoc: item.documento,
  });

  return (
    <>
      <PageHeading
        title={item.documento}
        eyebrow="Detalle financiero · DEMO"
        description={`${item.tercero} · ${item.concepto}`}
      />
      <FlowStepper
        eyebrow="Flujo de Administración y Finanzas"
        title={`Paso 4 · Documento ${item.documento}`}
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
      <FinanceDetailClient
        key={`${item.id}-${item.version}`}
        initialItem={item}
        canManage={hasPermission(actor, 'finanzas.demo.administrar')}
      />
    </>
  );
}
