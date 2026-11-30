import type { Metadata } from 'next';
import { AccessView } from '@/modules/identidad/access-view';

export const metadata: Metadata = { title: 'Recuperar acceso' };

export default function RecoveryPage() {
  return <AccessView mode="recovery" />;
}
