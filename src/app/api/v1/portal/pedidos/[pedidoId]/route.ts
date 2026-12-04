import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';
import { obtenerPedidoPortal } from '@/modules/portal/portal-service';

export async function GET(
  _request: Request,
  context: { params: Promise<{ pedidoId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('cliente');
    const { pedidoId } = await context.params;
    const pedido = await obtenerPedidoPortal(actor, pedidoId);
    return jsonData(pedido);
  } catch (error) {
    return toProblemResponse(error);
  }
}
