import { registrarEntregaCliente } from '@/modules/calidad/quality-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

type Context = { params: Promise<{ ordenId: string }> };

export async function POST(request: Request, { params }: Context) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const key = extractIdempotencyKey(request, false);
    const body = await readJsonBody<Record<string, unknown>>(request);
    const result = await registrarEntregaCliente(actor, (await params).ordenId, body, key);
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
