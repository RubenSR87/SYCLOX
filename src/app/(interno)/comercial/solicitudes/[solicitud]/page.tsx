import { notFound } from 'next/navigation';
import { RequestDetail } from '@/modules/comercial/commercial-views';
import { requestExample } from '@/modules/comercial/demo';

export default async function InternalRequestPage({ params }: { params: Promise<{ solicitud: string }> }) {
  if ((await params).solicitud !== requestExample.id) notFound();
  return <RequestDetail />;
}
