import { trazabilidad } from '@/modules/calidad/trazabilidad-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonPaginated, parsePagination } from '@/server/http/response';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const query = new URL(request.url).searchParams;
    const pagination = parsePagination(query);
    const result = await trazabilidad(actor, query, pagination);
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}
