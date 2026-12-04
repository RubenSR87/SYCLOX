import { requireInternalPageAccess } from '@/server/auth/guards';
import { ApprovalQueue, ApprovalView } from '@/modules/comercial/approval-view';
import { draft } from '@/modules/comercial/demo';

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ version?: string }> }) {
  await requireInternalPageAccess('/comercial/aprobaciones');
  const { version } = await searchParams;
  return version === String(draft.version) ? <ApprovalView /> : <ApprovalQueue />;
}
