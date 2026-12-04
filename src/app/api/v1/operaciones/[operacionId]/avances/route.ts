import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import {
  jsonData,
  jsonPaginated,
  parsePagination,
  readJsonBody,
  verifySameOrigin,
} from '@/server/http/response';
import { listarAvancesOperacion, registrarAvance } from '@/modules/produccion/progress-service';

export async function GET(
  request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { operacionId } = await context.params;
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarAvancesOperacion(actor, operacionId, pagination);
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ operacionId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { operacionId } = await context.params;
    const idempotencyKey = extractIdempotencyKey(request, true)!;
    const body = await readJsonBody<{
      maquinaId?: unknown;
      cantidad?: unknown;
      duracionMin?: unknown;
      fechaEjecucion?: unknown;
      nota?: unknown;
    }>(request);

    const result = await registrarAvance(
      actor,
      operacionId,
      {
        maquinaId: body.maquinaId,
        cantidad: body.cantidad,
        duracionMin: body.duracionMin,
        fechaEjecucion: body.fechaEjecucion,
        nota: body.nota,
      },
      idempotencyKey,
    );

    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
