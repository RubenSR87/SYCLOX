import type { Metadata } from 'next';
import { AccessView } from '@/modules/identidad/access-view';

export const metadata: Metadata = { title: 'Acceso' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const { estado } = await searchParams;
  return <AccessView status={estado === 'vencida' || estado === 'sin-acceso' ? estado : undefined} />;
}
