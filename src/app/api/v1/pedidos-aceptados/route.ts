import { listarPedidosAceptadosDisponibles } from '@/modules/produccion/orders-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonPaginated, paginateSlice, parsePagination } from '@/server/http/response';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const pedidos = await listarPedidosAceptadosDisponibles(actor, {
      empresaId: searchParams.get('empresaId') ?? undefined,
      q: searchParams.get('q') ?? undefined,
    });
    const { items, meta } = paginateSlice(pedidos, pagination);
    return jsonPaginated(items, meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}
