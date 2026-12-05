import { requireInternalPageAccess } from '@/server/auth/guards';
import { CommercialHome } from '@/modules/comercial/commercial-views';

export default async function CommercialPage() {
  const actor = await requireInternalPageAccess('/comercial');
  return <CommercialHome permisos={actor.permisos} />;
}
