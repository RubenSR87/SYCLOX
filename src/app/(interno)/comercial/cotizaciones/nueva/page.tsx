import { QuoteDraftForm } from '@/modules/comercial/commercial-views';
import { listarComponentes } from '@/modules/catalogo/catalog-service';
import { listarSolicitudesComercial } from '@/modules/portal/requests-service';
import {
  canAccessEmpresa,
  hasPermission,
  requireInternalPageAccess,
} from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import { queryValue } from '@/ui/query';

export const dynamic = 'force-dynamic';

export default async function NewQuotePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/comercial/cotizaciones/nueva');
  const { parte, solicitud } = await searchParams;

  const db = await readState();
  const empresas = db.empresas
    .filter((e) => e.activa && canAccessEmpresa(actor, e.id))
    .map((e) => ({ id: e.id, nombre: e.nombre }));

  const componentes = hasPermission(actor, 'catalogo.leer')
    ? (await listarComponentes(actor, {}, { pagina: 1, limite: 100 })).items.map((c) => ({
        id: c.id,
        numeroParte: c.numeroParte,
        nombre: c.nombre,
      }))
    : db.componentes.map((c) => ({
        id: c.id,
        numeroParte: c.numeroParte,
        nombre: c.nombre,
      }));
  const solRes = await listarSolicitudesComercial(actor, {}, { pagina: 1, limite: 100 });

  return (
    <QuoteDraftForm
      part={queryValue(parte)}
      request={queryValue(solicitud)}
      empresas={empresas}
      componentes={componentes}
      solicitudes={solRes.items.map((s) => ({
        id: s.id,
        codigo: s.codigo,
        empresaId: s.empresaId ?? '',
        empresaNombre: s.empresaNombre ?? '',
        cantidad: s.cantidad,
        descripcion: s.descripcion,
        referencia: db.solicitudes.find((raw) => raw.id === s.id)?.referencia ?? null,
      }))}
      permisos={actor.permisos}
    />
  );
}
