import { AccessStatus } from '@/ui/access-status';

export default function NotFound() {
  return <AccessStatus title="404 · Vista no encontrada" detail="La dirección no corresponde a una vista o a un registro disponible." />;
}
