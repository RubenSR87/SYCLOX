import { reportarMaterialDesdePlanta } from '@/modules/materiales/materials-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

type Context = { params: Promise<{ operacionId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const key = extractIdempotencyKey(request, true)!;
    const body = await readJsonBody<Record<string, unknown>>(request);
    const result = await reportarMaterialDesdePlanta(actor, (await params).operacionId, body, key);
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
