import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { listarCotizaciones } from '@/modules/comercial/quote-service';
import { PageHeading, Panel, RowLink } from '@/ui/primitives';
import { ApprovalQueue, ApprovalView } from '@/modules/comercial/approval-view';
import { draft } from '@/modules/comercial/demo';

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ version?: string }> }) {
  const actor = await requireInternalPageAccess('/comercial/aprobaciones');
  if (hasPermission(actor, 'produccion.supervision.leer')) {
    const { items } = await listarCotizaciones(actor, { estado: 'pendiente_revision' }, { pagina: 1, limite: 25 });
    return <>
      <PageHeading title="Cotizaciones en revisión" />
      <Panel title="Versiones pendientes">
        {items.length === 0 ? <p>No hay cotizaciones en revisión.</p> : <ul className="records">
          {items.map((quote) => <li key={quote.id}>{quote.codigo} · {quote.empresaNombre}
            <RowLink href={`/comercial/cotizaciones/${quote.codigo}`} label={`Consultar ${quote.codigo}`} />
          </li>)}
        </ul>}
      </Panel>
    </>;
  }
  const { version } = await searchParams;
  return version === String(draft.version) ? <ApprovalView /> : <ApprovalQueue />;
}
