import { editarOrden, obtenerOrdenAutorizada } from '@/modules/produccion/orders-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

type Context = { params: Promise<{ ordenId: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const actor = await requireActorWithAmbito('interno');
    return jsonData(await obtenerOrdenAutorizada(actor, (await params).ordenId));
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    return jsonData(await editarOrden(actor, (await params).ordenId, await readJsonBody(request)));
  } catch (error) {
    return toProblemResponse(error);
  }
}
