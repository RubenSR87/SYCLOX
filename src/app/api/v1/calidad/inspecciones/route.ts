import { listarInspecciones, crearInspeccion } from '@/modules/calidad/quality-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, jsonPaginated, parsePagination, readJsonBody, verifySameOrigin } from '@/server/http/response';
import { extractIdempotencyKey } from '@/server/http/idempotency';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const query = new URL(request.url).searchParams;
    const pagination = parsePagination(query);
    const result = await listarInspecciones(actor, query, pagination);
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const result = await crearInspeccion(actor, await readJsonBody(request), extractIdempotencyKey(request, false));
    return jsonData(result.data, { status: result.status, location: result.location ?? undefined });
  } catch (error) {
    return toProblemResponse(error);
  }
}
