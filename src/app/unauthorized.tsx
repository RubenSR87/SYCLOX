import { AccessStatus } from '@/ui/access-status';

export default function Unauthorized() {
  return <AccessStatus title="401 · Inicia sesión" detail="Se requiere una sesión válida para continuar." href="/acceso" action="Ir al acceso" />;
}
