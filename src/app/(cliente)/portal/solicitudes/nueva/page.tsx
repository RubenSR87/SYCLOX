import { PortalRequestForm } from '@/modules/portal/portal-views';
import { requirePortalRequestsActor } from '@/modules/portal/requests-service';
import { readState } from '@/server/db/storage';

export const dynamic = 'force-dynamic';

export default async function NewPortalRequestPage() {
  const actor = await requirePortalRequestsActor();
  const db = await readState();
  const defaultEmail = db.usuarios.find((u) => u.id === actor.usuarioId)?.email;
  return <PortalRequestForm defaultEmail={defaultEmail} />;
}
