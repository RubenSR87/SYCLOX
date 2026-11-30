import { notFound } from 'next/navigation';
import { draft } from '@/modules/comercial/demo';
import { QuoteEditor } from '@/modules/comercial/quote-editor';

export function generateStaticParams() {
  return [{ cotizacion: draft.id }];
}

export default async function QuotePage({ params }: { params: Promise<{ cotizacion: string }> }) {
  if ((await params).cotizacion !== draft.id) notFound();
  return <QuoteEditor />;
}
