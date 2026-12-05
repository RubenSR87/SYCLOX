import { notFound } from 'next/navigation';
import { buildOperationalStageFlow } from '@/modules/flujo/workflow-config';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { TechnicalPanel } from '@/modules/produccion/technical-panel';
import { listTechnical } from '@/modules/produccion/technical-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';
import { FlowStepper } from '@/ui/flow-stepper';
import { PageHeading, Panel } from '@/ui/primitives';
import { queryValue } from '@/ui/query';

export default async function PreparationPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/preparacion');
  const key = queryValue((await searchParams).orden);
  const { items } = await listarOrdenes(actor, {}, { pagina: 1, limite: 100 }, 'produccion.instrucciones.leer');
  const data = key ? await listTechnical(actor, key).catch((error) => {
    if (error instanceof DomainError && error.status === 404) notFound();
    throw error;
  }) : null;
  const flow = buildOperationalStageFlow({
    activeStageId: 'preparacion',
    permisos: actor.permisos,
  });

  return <>
    <PageHeading title="Preparación técnica" description="Revisiones documentales por orden de producción." />
    {flow.steps.length > 0 && (
      <FlowStepper
        eyebrow="Flujo operativo HANEX"
        title="Preparación técnica en la secuencia"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
    )}
    <Panel title="Seleccionar orden"><form className="filter-form" method="get">
      <label>Orden <select name="orden" defaultValue={data?.orden ?? ''} required>
        <option value="">Seleccionar</option>
        {data && !items.some((item) => item.numeroOrden === data.orden) && <option value={data.orden}>{data.orden}</option>}
        {items.map((item) => <option key={item.id} value={item.numeroOrden}>{item.numeroOrden} · {item.numeroParte}</option>)}
      </select></label>
      <button className="button button--primary">Consultar</button>
    </form></Panel>
    {data && <TechnicalPanel key={data.orden} data={data} canEdit={actor.permisos.includes('produccion.instrucciones.editar')}
      canApprove={actor.permisos.includes('produccion.instrucciones.vincular')} />}
  </>;
}
