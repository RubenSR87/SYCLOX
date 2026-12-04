import { requireInternalPageAccess } from '@/server/auth/guards';
import { CommercialHome } from '@/modules/comercial/commercial-views';

export default async function CommercialPage() {
  await requireInternalPageAccess('/comercial');
  return <CommercialHome />;
}
