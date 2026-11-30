import { Brand } from '@/ui/brand';
import { ButtonLink } from '@/ui/primitives';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="error-page">
      <Brand href="/inicio" />
      <h1>Vista no encontrada</h1>
      <p className="muted">La dirección no corresponde a una vista o registro de la demostración.</p>
      <ButtonLink href="/inicio" icon={ArrowLeft} variant="primary">Volver al inicio</ButtonLink>
    </main>
  );
}
