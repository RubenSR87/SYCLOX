import { notFound } from 'next/navigation';
import { movimientoDemo, soles } from '@/modules/finanzas/finance-demo';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { ButtonLink, DataCells, PageHeading, Panel } from '@/ui/primitives';

export default async function FinanceDetail({ params }: { params: Promise<{ movimiento: string }> }) {
  await requireInternalPageAccess('/finanzas');
  const item = movimientoDemo((await params).movimiento);
  if (!item) notFound();
  return <>
    <PageHeading title={item.documento} eyebrow="DEMO · Solo consulta" description={item.concepto}>
      <ButtonLink href="/finanzas">Volver a Finanzas</ButtonLink>
    </PageHeading>
    <Panel title="Detalle del movimiento">
      <DataCells items={[
        { label: 'Tercero ficticio', value: item.tercero }, { label: 'Tipo', value: item.tipo },
        { label: 'Importe', value: soles(item.centimos) }, { label: 'Estado', value: item.estado },
        { label: 'Fecha', value: item.fecha }, { label: 'Vencimiento', value: item.vence },
      ]} />
    </Panel>
  </>;
}
