import { PortalRequestForm } from '@/modules/portal/portal-views';
import { requirePortalRequestsActor } from '@/modules/portal/requests-service';

export const dynamic = 'force-dynamic';

export default async function NewPortalRequestPage() {
  await requirePortalRequestsActor();
  return <PortalRequestForm />;
}
