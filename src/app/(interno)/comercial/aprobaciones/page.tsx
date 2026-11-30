import { ApprovalQueue, ApprovalView } from '@/modules/comercial/approval-view';
import { draft } from '@/modules/comercial/demo';

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ version?: string }> }) {
  const { version } = await searchParams;
  return version === String(draft.version) ? <ApprovalView /> : <ApprovalQueue />;
}
