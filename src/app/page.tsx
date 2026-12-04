import { redirect } from 'next/navigation';
import { resolveCurrentSession } from '@/server/auth/session-service';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const resolution = await resolveCurrentSession();
  if (resolution.ok) {
    redirect(resolution.actor.ambito === 'cliente' ? '/portal' : '/inicio');
  }
  if (resolution.reason === 'vencida') {
    redirect('/acceso?estado=vencida');
  }
  redirect('/acceso');
}
