import { requireInternalPageAccess } from '@/server/auth/guards';
import { notFound } from 'next/navigation';
import { PostSaleDetail, postSaleExampleId } from '@/modules/posventa/post-sale-views';

export default async function PostSaleDetailPage({ params }: { params: Promise<{ reporte: string }> }) {
  await requireInternalPageAccess('/posventa');
  if ((await params).reporte !== postSaleExampleId) notFound();
  return <PostSaleDetail />;
}
