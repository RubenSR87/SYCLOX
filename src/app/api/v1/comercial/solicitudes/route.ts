import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonPaginated, parsePagination } from '@/server/http/response';
import { listarSolicitudesComercial } from '@/modules/portal/requests-service';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarSolicitudesComercial(
      actor,
      {
        estado: searchParams.get('estado') ?? undefined,
        empresaId: searchParams.get('empresaId') ?? undefined,
      },
      pagination,
    );
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}
