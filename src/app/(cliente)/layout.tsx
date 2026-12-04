import type { ReactNode } from 'react';
import { toPublicSession } from '@/server/auth/actor';
import { requirePageActor } from '@/server/auth/guards';
import { WorkspaceShell } from '@/ui/shell';

export const dynamic = 'force-dynamic';

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const actor = await requirePageActor('cliente');
  return (
    <WorkspaceShell mode="portal" session={toPublicSession(actor)}>
      {children}
    </WorkspaceShell>
  );
}
