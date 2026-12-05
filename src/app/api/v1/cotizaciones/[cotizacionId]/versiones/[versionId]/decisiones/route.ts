import { decidirVersionCotizacion } from '@/modules/comercial/quote-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

export async function POST(
  request: Request,
  context: { params: Promise<{ cotizacionId: string; versionId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { cotizacionId, versionId } = await context.params;
    const body = await readJsonBody<Record<string, unknown>>(request);
    const result = await decidirVersionCotizacion(
      actor,
      cotizacionId,
      versionId,
      body,
      extractIdempotencyKey(request, false),
    );
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
