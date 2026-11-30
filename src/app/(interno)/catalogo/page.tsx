import type { Metadata } from 'next';
import { CatalogView } from '@/modules/catalogo/catalog-views';
import { queryValue } from '@/ui/query';

export const metadata: Metadata = { title: 'Catálogo técnico' };

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { q, material, proceso } = await searchParams;
  return <CatalogView query={queryValue(q)} material={queryValue(material)} process={queryValue(proceso)} />;
}
