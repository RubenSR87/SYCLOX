import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonPaginated, parsePagination } from '@/server/http/response';
import { listarHistorialComponente } from '@/modules/catalogo/catalog-service';

export async function GET(
  request: Request,
  context: { params: Promise<{ componenteId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { componenteId } = await context.params;
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarHistorialComponente(actor, componenteId, pagination);
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}
