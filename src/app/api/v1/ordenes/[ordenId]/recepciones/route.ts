import { listarRecepciones, registrarRecepcion } from '@/modules/calidad/quality-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, jsonPaginated, parsePagination, readJsonBody, verifySameOrigin } from '@/server/http/response';
import { extractIdempotencyKey } from '@/server/http/idempotency';

export async function GET(request: Request, { params }: { params: Promise<{ ordenId: string }> }) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const query = new URL(request.url).searchParams;
    const pagination = parsePagination(query);
    const result = await listarRecepciones(actor, (await params).ordenId, pagination);
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ ordenId: string }> }) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const result = await registrarRecepcion(actor, (await params).ordenId, await readJsonBody(request), extractIdempotencyKey(request, true)!);
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
