import { requireInternalPageAccess } from '@/server/auth/guards';
import { PostSaleForm } from '@/modules/posventa/post-sale-views';

export default async function NewPostSalePage() {
  await requireInternalPageAccess('/posventa/nuevo');
  return <PostSaleForm />;
}
