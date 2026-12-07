import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AccessView } from '@/modules/identidad/access-view';
import { workspaceEntry } from '@/modules/identidad/workspace-access';
import { resolveCurrentSession } from '@/server/auth/session-service';
import { namedDemoAccounts } from '@/server/db/rbac-demo';

export const metadata: Metadata = { title: 'Acceso' };
export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string }>;
}) {
  const resolution = await resolveCurrentSession();
  if (resolution.ok) {
    redirect(workspaceEntry(resolution.actor.ambito));
  }

  const { estado } = await searchParams;
  const computedStatus =
    estado === 'vencida' || estado === 'sin-acceso'
      ? estado
      : resolution.reason === 'vencida'
        ? 'vencida'
        : undefined;

  const demo = process.env.NODE_ENV === 'development' ? {
    named: namedDemoAccounts.map(({ email, name, function: label }) => ({ email, label: `${name} — ${label}` })),
  } : undefined;
  return <AccessView status={computedStatus} demo={demo} />;
}
