import { MaterialsList } from '@/modules/materiales/material-views';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { ButtonLink } from '@/ui/primitives';

export const dynamic = 'force-dynamic';

export default async function MaterialsPage() {
  const actor = await requireInternalPageAccess('/materiales');
  const res = await listarOrdenes(actor, {}, { pagina: 1, limite: 50 }, 'materiales.consumos.leer');
  return <>
    {actor.permisos.includes('materiales.importar') && <ButtonLink href="/materiales/importaciones">Importar consumos</ButtonLink>}
    <MaterialsList ordenes={res.items} />
  </>;
}
