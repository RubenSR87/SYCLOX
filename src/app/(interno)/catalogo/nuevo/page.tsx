import { requireInternalPageAccess } from '@/server/auth/guards';
import { PartForm } from '@/modules/catalogo/part-form';

export default async function NewPartPage() {
  await requireInternalPageAccess('/catalogo/nuevo');
  return <PartForm />;
}
