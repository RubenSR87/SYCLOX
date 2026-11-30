import { WorkspaceShell } from '@/ui/shell';
import type { ReactNode } from 'react';

export default function PortalLayout({ children }: { children: ReactNode }) {
  return <WorkspaceShell mode="portal">{children}</WorkspaceShell>;
}
