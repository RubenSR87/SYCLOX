import { requireInternalPageAccess } from '@/server/auth/guards';
import { QualityList } from '@/modules/calidad/quality-views';

export default async function QualityPage() {
  await requireInternalPageAccess('/calidad');
  return <QualityList />;
}
