import { ArrowLeft } from 'lucide-react';
import { buildCommercialFlowSteps } from '@/modules/flujo/workflow-config';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { listarCotizaciones } from '@/modules/comercial/quote-service';
import { FlowStepper } from '@/ui/flow-stepper';
import { ButtonLink, EmptyState, PageHeading, Panel, RowLink } from '@/ui/primitives';
import { ApprovalQueue, ApprovalView } from '@/modules/comercial/approval-view';
import { draft } from '@/modules/comercial/demo';

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ version?: string }> }) {
  const actor = await requireInternalPageAccess('/comercial/aprobaciones');
  const flow = buildCommercialFlowSteps({
    activeStepId: 'aprobaciones',
    permisos: actor.permisos,
  });

  if (hasPermission(actor, 'produccion.supervision.leer')) {
    const { items } = await listarCotizaciones(actor, { estado: 'pendiente_revision' }, { pagina: 1, limite: 25 });
    return (
      <>
        <PageHeading
          title="Cotizaciones en revisión"
          description="Consulta las versiones enviadas a revisión comercial o continúa hacia Planeamiento."
        >
          <ButtonLink href="/comercial/cotizaciones" icon={ArrowLeft}>
            Cotizaciones y PDF
          </ButtonLink>
        </PageHeading>
        <FlowStepper
          eyebrow="Flujo comercial HANEX"
          title="Aprobación y paso siguiente"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
        <Panel title="Versiones pendientes">
          {items.length === 0 ? (
            <EmptyState title="Sin versiones en revisión">
              No hay cotizaciones pendientes de revisión en este momento. Puedes revisar las cotizaciones existentes o continuar a Planeamiento.
            </EmptyState>
          ) : (
            <ul className="records">
              {items.map((quote) => (
                <li key={quote.id}>
                  <div className="record-copy">
                    <strong className="code">{quote.codigo}</strong>
                    <p>{quote.empresaNombre}</p>
                  </div>
                  <RowLink
                    href={`/comercial/cotizaciones/${quote.codigo}`}
                    label={`Consultar ${quote.codigo}`}
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </>
    );
  }

  const { version } = await searchParams;
  return (
    <>
      <FlowStepper
        eyebrow="Flujo comercial HANEX"
        title="Aprobación y publicación"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
      {version === String(draft.version) ? <ApprovalView /> : <ApprovalQueue />}
    </>
  );
}
