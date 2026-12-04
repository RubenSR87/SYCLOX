import { redirect } from 'next/navigation';
import { workspaceEntry } from '@/modules/identidad/workspace-access';
import { resolveCurrentSession } from '@/server/auth/session-service';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const resolution = await resolveCurrentSession();
  if (resolution.ok) {
    redirect(workspaceEntry(resolution.actor.ambito));
  }
  if (resolution.reason === 'vencida') {
    redirect('/acceso?estado=vencida');
  }
  redirect('/acceso');
}
