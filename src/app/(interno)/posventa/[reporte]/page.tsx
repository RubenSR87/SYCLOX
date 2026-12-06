import { notFound } from 'next/navigation';
import { obtenerReportePosventa } from '@/modules/posventa/post-sale-service';
import { PostSaleDetail } from '@/modules/posventa/post-sale-views';
import { hasPermission, requireInternalPageAccess } from '@/server/auth/guards';
import { DomainError } from '@/server/http/problem';

export const dynamic = 'force-dynamic';

export default async function PostSaleDetailPage({
  params,
}: {
  params: Promise<{ reporte: string }>;
}) {
  const actor = await requireInternalPageAccess('/posventa');
  const { reporte: reporteKey } = await params;

  let reporte: Awaited<ReturnType<typeof obtenerReportePosventa>>;
  try {
    reporte = await obtenerReportePosventa(actor, reporteKey);
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }

  return (
    <PostSaleDetail
      reporte={reporte}
      canEvaluate={hasPermission(actor, 'posventa.evaluaciones.crear')}
    />
  );
}
