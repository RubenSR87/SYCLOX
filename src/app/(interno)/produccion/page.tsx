import { ProductionView } from '@/modules/produccion/production-views';
import { queryValue } from '@/ui/query';

export default async function ProductionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { fase, prioridad, fecha } = await searchParams;
  return <ProductionView phase={queryValue(fase)} priority={queryValue(prioridad)} date={queryValue(fecha)} />;
}
