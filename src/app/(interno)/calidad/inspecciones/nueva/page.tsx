import { requireInternalPageAccess } from '@/server/auth/guards';
import { NewInspection } from '@/modules/calidad/quality-views';

export default async function NewInspectionPage() {
  await requireInternalPageAccess('/calidad/inspecciones/nueva');
  return <NewInspection />;
}
