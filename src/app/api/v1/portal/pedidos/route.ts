import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonPaginated, parsePagination } from '@/server/http/response';
import { listarPedidosPortal } from '@/modules/portal/portal-service';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('cliente');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarPedidosPortal(
      actor,
      { estado: searchParams.get('estado') ?? undefined },
      pagination,
    );
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}
