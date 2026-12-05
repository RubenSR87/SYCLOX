import { RequestList } from '@/modules/comercial/commercial-views';
import { listarSolicitudesComercial } from '@/modules/portal/requests-service';
import { canAccessEmpresa, hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import { Panel } from '@/ui/primitives';
import { CommercialRequestForm } from '@/modules/comercial/commercial-request-form';
import { parsePagination } from '@/server/http/response';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function InternalRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/comercial/solicitudes');
  const { estado, pagina } = await searchParams;
  const estadoFilter = queryValue(estado);
  const pageNum = queryValue(pagina);
  const pagination = parsePagination(new URLSearchParams(pageNum ? { pagina: pageNum } : {}));

  const [result, db] = await Promise.all([
    listarSolicitudesComercial(
      actor,
      { estado: estadoFilter || undefined },
      pagination,
    ),
    readState(),
  ]);
  const visibleCompanies = db.empresas
    .filter((company) => company.activa && canAccessEmpresa(actor, company.id))
    .map(({ id, nombre }) => ({ id, nombre }));
  const companiesForCreate = hasPermission(actor, 'comercial.solicitudes.crear')
    ? visibleCompanies
    : null;

  return (
    <>
      <RequestList
        items={result.items}
        estadoFilter={estadoFilter}
        permisos={actor.permisos}
        empresasAlcance={visibleCompanies.map((c) => c.nombre)}
      />
      {companiesForCreate && (
        <Panel title="Nuevo requerimiento">
          <CommercialRequestForm companies={companiesForCreate} />
        </Panel>
      )}
    </>
  );
}
