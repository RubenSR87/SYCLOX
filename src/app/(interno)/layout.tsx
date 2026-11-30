import { WorkspaceShell } from '@/ui/shell';
import type { ReactNode } from 'react';

export default function InternalLayout({ children }: { children: ReactNode }) {
  return <WorkspaceShell mode="internal">{children}</WorkspaceShell>;
}
