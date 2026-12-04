import { listOperationEvents, recordOperationEvent } from '@/modules/produccion/operation-events-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, jsonPaginated, parsePagination, readJsonBody, verifySameOrigin } from '@/server/http/response';

type Context = { params: Promise<{ operacionId: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const pagination = parsePagination(new URL(request.url).searchParams);
    const result = await listOperationEvents(actor, (await params).operacionId, pagination);
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const key = extractIdempotencyKey(request, true)!;
    const result = await recordOperationEvent(actor, (await params).operacionId, await readJsonBody(request), key);
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
