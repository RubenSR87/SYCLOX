import type { ReactNode } from 'react';
import { toPublicSession } from '@/server/auth/actor';
import { requirePageActor } from '@/server/auth/guards';
import { WorkspaceShell } from '@/ui/shell';

export const dynamic = 'force-dynamic';

export default async function InternalLayout({ children }: { children: ReactNode }) {
  const actor = await requirePageActor('interno');
  return (
    <WorkspaceShell mode="internal" session={toPublicSession(actor)}>
      {children}
    </WorkspaceShell>
  );
}
