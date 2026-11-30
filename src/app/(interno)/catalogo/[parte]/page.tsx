import { notFound } from 'next/navigation';
import { PartView } from '@/modules/catalogo/catalog-views';
import { findPart, parts } from '@/modules/catalogo/demo';

export function generateStaticParams() {
  return parts.map((part) => ({ parte: part.id }));
}

export default async function PartPage({ params, searchParams }: { params: Promise<{ parte: string }>; searchParams: Promise<{ vista?: string }> }) {
  const [{ parte }, { vista }] = await Promise.all([params, searchParams]);
  const part = findPart(parte);
  if (!part) notFound();
  return <PartView part={part} tab={vista} />;
}
