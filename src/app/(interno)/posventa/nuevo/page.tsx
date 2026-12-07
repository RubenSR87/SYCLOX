import { listarCatalogoFormularioPosventa } from '@/modules/posventa/post-sale-service';
import { PostSaleForm } from '@/modules/posventa/post-sale-views';
import { requireInternalPageAccess } from '@/server/auth/guards';

export const dynamic = 'force-dynamic';

export default async function NewPostSalePage() {
  const actor = await requireInternalPageAccess('/posventa/nuevo');
  const catalogo = await listarCatalogoFormularioPosventa(actor);

  return (
    <PostSaleForm
      empresas={catalogo.empresas}
      pedidos={catalogo.pedidos}
      componentes={catalogo.componentes}
    />
  );
}
