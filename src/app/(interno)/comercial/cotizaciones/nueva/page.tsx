import { QuoteDraftForm } from '@/modules/comercial/commercial-views';
import { queryValue } from '@/ui/query';

export default async function NewQuotePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { parte, solicitud } = await searchParams;
  return <QuoteDraftForm part={queryValue(parte)} request={queryValue(solicitud)} />;
}
