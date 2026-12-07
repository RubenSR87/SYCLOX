import {
  crearEvaluacionPosventa,
  listarEvaluacionesPosventa,
} from '@/modules/posventa/post-sale-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { DomainError, toProblemResponse } from '@/server/http/problem';
import {
  jsonData,
  jsonPaginated,
  parsePagination,
  verifySameOrigin,
} from '@/server/http/response';

export async function GET(
  request: Request,
  context: { params: Promise<{ reporteId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { reporteId } = await context.params;
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarEvaluacionesPosventa(actor, reporteId, pagination);
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ reporteId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { reporteId } = await context.params;
    const idempotencyKey = extractIdempotencyKey(request, false);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new DomainError({
        status: 400,
        code: 'PETICION_INVALIDA',
        detail: 'El cuerpo JSON de la evaluación no es válido.',
      });
    }

    const result = await crearEvaluacionPosventa(actor, reporteId, body, idempotencyKey);
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
