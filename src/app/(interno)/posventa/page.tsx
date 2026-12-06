import { listarReportesPosventa } from '@/modules/posventa/post-sale-service';
import { PostSaleList } from '@/modules/posventa/post-sale-views';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function PostSalePage() {
  const actor = await requireInternalPageAccess('/posventa');
  const result = await listarReportesPosventa(actor, {}, { pagina: 1, limite: 50 });

  return (
    <PostSaleList
      reportes={result.items}
      canCreate={hasPermission(actor, 'posventa.reportes.crear')}
      permisos={actor.permisos}
    />
  );
}
