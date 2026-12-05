import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { notFound } from 'next/navigation';
import { PartView } from '@/modules/catalogo/catalog-views';
import {
  listarHistorialComponente,
  obtenerComponente,
} from '@/modules/catalogo/catalog-service';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function PartPage({
  params,
  searchParams,
}: {
  params: Promise<{ parte: string }>;
  searchParams: Promise<{ vista?: string }>;
}) {
  const actor = await requireInternalPageAccess('/catalogo');
  const [{ parte }, { vista }] = await Promise.all([params, searchParams]);

  let data: Awaited<ReturnType<typeof loadPartData>> | null = null;
  async function loadPartData() {
    const [part, history] = await Promise.all([
      obtenerComponente(actor, parte),
      listarHistorialComponente(actor, parte, { pagina: 1, limite: 50 }),
    ]);
    return { part, history };
  }

  try {
    data = await loadPartData();
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return (
    <PartView
      part={data.part}
      history={data.history.items}
      tab={vista}
      canEdit={hasPermission(actor, 'catalogo.editar')}
      canQuote={hasPermission(actor, 'cotizaciones.editar')}
    />
  );
}
