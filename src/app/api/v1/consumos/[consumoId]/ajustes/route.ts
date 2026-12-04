import { ajustarConsumo } from '@/modules/materiales/materials-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

export async function POST(request: Request, { params }: { params: Promise<{ consumoId: string }> }) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const key = extractIdempotencyKey(request, true)!;
    const result = await ajustarConsumo(actor, (await params).consumoId, await readJsonBody(request), key);
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
