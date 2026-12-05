import { notFound } from 'next/navigation';
import { buildFinanceFlowSteps } from '@/modules/flujo/workflow-config';
import { movimientoDemo, soles } from '@/modules/finanzas/finance-demo';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { ButtonLink, DataCells, PageHeading, Panel } from '@/ui/primitives';

export default async function FinanceDetail({ params }: { params: Promise<{ movimiento: string }> }) {
  const actor = await requireInternalPageAccess('/finanzas');
  const item = movimientoDemo((await params).movimiento);
  if (!item) notFound();
  const flow = buildFinanceFlowSteps({
    activeStepId: 'movimientos',
    permisos: actor.permisos,
    movimientoDoc: item.documento,
  });

  return <>
    <PageHeading title={item.documento} eyebrow="DEMO · Solo consulta" description={item.concepto}>
      <ButtonLink href="/finanzas">Volver a Finanzas</ButtonLink>
    </PageHeading>
    <FlowStepper
      eyebrow="Flujo de Administración y Finanzas"
      title={`Detalle · ${item.documento}`}
      steps={flow.steps}
      previous={flow.previous}
      next={flow.next}
      compact
    />
    <Panel title="Detalle del movimiento">
      <DataCells items={[
        { label: 'Tercero ficticio', value: item.tercero }, { label: 'Tipo', value: item.tipo },
        { label: 'Importe', value: soles(item.centimos) }, { label: 'Estado', value: item.estado },
        { label: 'Fecha', value: item.fecha }, { label: 'Vencimiento', value: item.vence },
      ]} />
    </Panel>
  </>;
}
