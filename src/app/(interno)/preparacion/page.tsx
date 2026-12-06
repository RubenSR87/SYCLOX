import { ClipboardList, FileCheck2, Search } from 'lucide-react';
import { notFound } from 'next/navigation';
import { buildOperationalStageFlow } from '@/modules/flujo/workflow-config';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { TechnicalPanel } from '@/modules/produccion/technical-panel';
import { listTechnical } from '@/modules/produccion/technical-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';
import { FlowStepper } from '@/ui/flow-stepper';
import { ButtonLink, EmptyState, PageHeading, Panel } from '@/ui/primitives';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function PreparationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/preparacion');
  const key = queryValue((await searchParams).orden);
  const { items } = await listarOrdenes(
    actor,
    {},
    { pagina: 1, limite: 100 },
    'produccion.instrucciones.leer',
  );
  const data = key
    ? await listTechnical(actor, key).catch((error) => {
        if (error instanceof DomainError && error.status === 404) notFound();
        throw error;
      })
    : null;
  const flow = buildOperationalStageFlow({
    activeStageId: 'preparacion',
    permisos: actor.permisos,
  });

  return (
    <div className="panel-stack">
      <PageHeading
        title="Preparación técnica"
        eyebrow="Ingeniería y documentación de planta"
        description="Revisa el plano vigente de cada orden, envía revisiones documentales a aprobación y vincúlalas a operaciones de taller."
      />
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

      <Panel title="Seleccionar orden de fabricación" icon={Search}>
        <div className="panel-body">
          <form className="filter-form" method="get" action="/preparacion">
            <div className="field">
              <label htmlFor="prep-orden">Orden</label>
              <select id="prep-orden" name="orden" defaultValue={data?.orden ?? ''} required>
                <option value="">Seleccionar orden...</option>
                {data && !items.some((item) => item.numeroOrden === data.orden) && (
                  <option value={data.orden}>{data.orden}</option>
                )}
                {items.map((item) => (
                  <option key={item.id} value={item.numeroOrden}>
                    {item.numeroOrden} · {item.numeroParte} · {item.componenteNombre} (
                    {item.estado === 'en_produccion'
                      ? 'En producción'
                      : item.estado === 'pendiente_calidad'
                        ? 'Pendiente de calidad'
                        : item.estado.replace(/_/g, ' ')}
                    )
                  </option>
                ))}
              </select>
            </div>
            <div className="actions">
              <button type="submit" className="button button--primary">
                <Search size={16} aria-hidden="true" />
                Consultar
              </button>
            </div>
          </form>
        </div>
      </Panel>

      {data ? (
        <TechnicalPanel
          key={data.orden}
          data={data}
          canEdit={actor.permisos.includes('produccion.instrucciones.editar')}
          canApprove={actor.permisos.includes('produccion.instrucciones.vincular')}
        />
      ) : (
        <Panel title="Sin orden seleccionada" icon={ClipboardList}>
          <div className="panel-body stack">
            <EmptyState title="Selecciona una orden para revisar sus planos">
              Elige una orden arriba para preparar una revisión del plano vigente o vincularla a sus operaciones en taller.
            </EmptyState>
            {items.length > 0 && (
              <div className="actions" style={{ justifyContent: 'center' }}>
                {items.slice(0, 8).map((item) => (
                  <ButtonLink
                    key={item.id}
                    href={`/preparacion?orden=${encodeURIComponent(item.numeroOrden)}`}
                    variant="secondary"
                    icon={FileCheck2}
                  >
                    {item.numeroOrden} · {item.numeroParte}
                  </ButtonLink>
                ))}
              </div>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
