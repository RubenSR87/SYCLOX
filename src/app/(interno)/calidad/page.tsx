import { QualityList } from '@/modules/calidad/quality-views';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { requireActorWithAmbito } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function QualityPage() {
  const actor = await requireActorWithAmbito('interno');
  const res = await listarOrdenes(actor, {}, { pagina: 1, limite: 50 });
  return <QualityList ordenes={res.items} />;
}
