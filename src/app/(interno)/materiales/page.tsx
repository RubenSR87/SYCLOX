import { MaterialsList } from '@/modules/materiales/material-views';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { requireActorWithAmbito } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function MaterialsPage() {
  const actor = await requireActorWithAmbito('interno');
  const res = await listarOrdenes(actor, {}, { pagina: 1, limite: 50 });
  return <MaterialsList ordenes={res.items} />;
}
