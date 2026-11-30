import type { Metadata } from 'next';
import { Dashboard } from '@/modules/inicio/dashboard';

export const metadata: Metadata = { title: 'Dashboard de producción' };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  const { filtro } = await searchParams;
  return <Dashboard filter={filtro} />;
}
