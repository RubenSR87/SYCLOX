import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, verifySameOrigin } from '@/server/http/response';
import { enviarVersionARevision } from '@/modules/comercial/quote-service';

export async function POST(
  request: Request,
  context: { params: Promise<{ cotizacionId: string; versionId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { cotizacionId, versionId } = await context.params;
    const idempotencyKey = extractIdempotencyKey(request, false);
    const result = await enviarVersionARevision(actor, cotizacionId, versionId, idempotencyKey);
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
