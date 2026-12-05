import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { buildCommercialFlowSteps } from '@/modules/flujo/workflow-config';
import { listarCotizaciones } from '@/modules/comercial/quote-service';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { ButtonLink, EmptyState, PageHeading, Panel, RowLink, Status } from '@/ui/primitives';

export const dynamic = 'force-dynamic';

export default async function ApprovalsPage() {
  const actor = await requireInternalPageAccess('/comercial/aprobaciones');
  const flow = buildCommercialFlowSteps({
    activeStepId: 'aprobaciones',
    permisos: actor.permisos,
  });

  const [{ items: pendientesRevision }, { items: aprobadas }] = await Promise.all([
    listarCotizaciones(actor, { estado: 'pendiente_revision' }, { pagina: 1, limite: 25 }),
    listarCotizaciones(actor, { estado: 'aprobada' }, { pagina: 1, limite: 25 }),
  ]);

  const porPublicar = aprobadas.filter((q) => !q.versionPublicadaId || q.versionPublicadaId !== q.versionActualId);
  const publicadas = aprobadas.filter((q) => q.versionPublicadaId && q.versionPublicadaId === q.versionActualId);
  const canDecide = hasPermission(actor, 'cotizaciones.decidir');
  const canPublish = hasPermission(actor, 'cotizaciones.publicar');

  return (
    <>
      <PageHeading
        title="Aprobaciones y publicación"
        description={
          canDecide || canPublish
            ? 'Aprueba cotizaciones en revisión, publícalas al portal del cliente y continúa al planeamiento.'
            : 'Consulta las versiones en revisión o aprobadas y continúa hacia Planeamiento.'
        }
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
      <div className="stack">
        <Panel
          title="Pendientes de revisión humana"
          tools={<Status tone={pendientesRevision.length ? 'warning' : 'neutral'}>{pendientesRevision.length}</Status>}
        >
          {pendientesRevision.length === 0 ? (
            <EmptyState title="Sin versiones en revisión">
              No hay cotizaciones pendientes de revisión en este momento. Cuando un borrador se envíe a revisión aparecerá aquí.
            </EmptyState>
          ) : (
            <ul className="records">
              {pendientesRevision.map((quote) => (
                <li key={quote.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {quote.codigo} · v{quote.versionActualNumero}
                    </strong>
                    <p>{quote.empresaNombre}</p>
                  </div>
                  <div className="record-actions">
                    <Status tone="warning">En revisión</Status>
                    <RowLink
                      href={`/comercial/cotizaciones/${quote.codigo}`}
                      label={canDecide ? `Revisar y aprobar ${quote.codigo}` : `Consultar ${quote.codigo}`}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Aprobadas listas para publicar al portal"
          tools={<Status tone={porPublicar.length ? 'accent' : 'neutral'}>{porPublicar.length}</Status>}
        >
          {porPublicar.length === 0 ? (
            <EmptyState title="Sin cotizaciones pendientes de publicación">
              Todas las versiones aprobadas ya se encuentran publicadas al cliente.
            </EmptyState>
          ) : (
            <ul className="records">
              {porPublicar.map((quote) => (
                <li key={quote.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {quote.codigo} · v{quote.versionActualNumero}
                    </strong>
                    <p>{quote.empresaNombre}</p>
                  </div>
                  <div className="record-actions">
                    <Status tone="accent">Aprobada</Status>
                    <RowLink
                      href={`/comercial/cotizaciones/${quote.codigo}`}
                      label={canPublish ? `Publicar ${quote.codigo}` : `Ver ${quote.codigo}`}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {publicadas.length > 0 && (
          <Panel title="Publicadas en el portal cliente" icon={CheckCircle2} tools={<Status tone="good">{publicadas.length}</Status>}>
            <ul className="records">
              {publicadas.map((quote) => (
                <li key={quote.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {quote.codigo} · v{quote.versionActualNumero}
                    </strong>
                    <p>{quote.empresaNombre}</p>
                  </div>
                  <div className="record-actions">
                    <Status tone="good">Publicada</Status>
                    <RowLink
                      href={`/comercial/cotizaciones/${quote.codigo}`}
                      label={`Gestionar ${quote.codigo}`}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
