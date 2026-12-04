import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonPaginated, parsePagination } from '@/server/http/response';
import { listarComponentes } from '@/modules/catalogo/catalog-service';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarComponentes(
      actor,
      {
        q: searchParams.get('q') ?? undefined,
        materialId: searchParams.get('materialId') ?? undefined,
        procesoId: searchParams.get('procesoId') ?? undefined,
      },
      pagination,
    );
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}
