import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonPaginated, parsePagination } from '@/server/http/response';
import { listarAsignacionesPlanta } from '@/modules/produccion/progress-service';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarAsignacionesPlanta(
      actor,
      {
        fecha: searchParams.get('fecha') ?? undefined,
        turnoId: searchParams.get('turnoId') ?? undefined,
      },
      pagination,
    );
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}
