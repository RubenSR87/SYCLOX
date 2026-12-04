import { requireInternalPageAccess } from '@/server/auth/guards';
import { MaterialsList } from '@/modules/materiales/material-views';

export default async function MaterialsPage() {
  await requireInternalPageAccess('/materiales');
  return <MaterialsList />;
}
