import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';
import { ajustarAvance } from '@/modules/produccion/progress-service';

export async function POST(
  request: Request,
  context: { params: Promise<{ avanceId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { avanceId } = await context.params;
    const idempotencyKey = extractIdempotencyKey(request, true)!;
    const body = await readJsonBody<{
      cantidad?: unknown;
      duracionMin?: unknown;
      motivo?: unknown;
      versionEsperada?: unknown;
    }>(request);

    const result = await ajustarAvance(
      actor,
      avanceId,
      {
        cantidad: body.cantidad,
        duracionMin: body.duracionMin,
        motivo: body.motivo,
        versionEsperada: body.versionEsperada,
      },
      idempotencyKey,
    );

    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
