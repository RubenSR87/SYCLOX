import { requireInternalPageAccess } from '@/server/auth/guards';
import { AdministrationView } from '@/modules/identidad/administration-view';

export default async function AdministrationPage() {
  await requireInternalPageAccess('/administracion');
  return <AdministrationView />;
}
