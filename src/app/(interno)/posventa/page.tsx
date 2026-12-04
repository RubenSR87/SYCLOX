import { requireInternalPageAccess } from '@/server/auth/guards';
import { PostSaleList } from '@/modules/posventa/post-sale-views';

export default async function PostSalePage() {
  await requireInternalPageAccess('/posventa');
  return <PostSaleList />;
}
