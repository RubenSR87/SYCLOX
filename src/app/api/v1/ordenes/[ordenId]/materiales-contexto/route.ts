import { listarContextoMaterialesOrden } from '@/modules/materiales/materials-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';

type Context = { params: Promise<{ ordenId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const data = await listarContextoMaterialesOrden(actor, (await params).ordenId);
    return jsonData(data);
  } catch (error) {
    return toProblemResponse(error);
  }
}
