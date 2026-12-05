import { AccessStatus } from '@/ui/access-status';

export default function Forbidden() {
  return <AccessStatus title="403 · Acceso restringido" detail="Tu cuenta no tiene permiso para consultar esta página o realizar esta acción." />;
}
