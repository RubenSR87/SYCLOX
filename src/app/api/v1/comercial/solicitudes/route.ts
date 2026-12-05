import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, jsonPaginated, parsePagination, readJsonBody, verifySameOrigin } from '@/server/http/response';
import { createCommercialRequest, listarSolicitudesComercial } from '@/modules/portal/requests-service';
import { extractIdempotencyKey } from '@/server/http/idempotency';

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const key = extractIdempotencyKey(request, true)!;
    const result = await createCommercialRequest(actor, await readJsonBody(request), key);
    return jsonData(result.data, { status: result.status, location: result.location });
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarSolicitudesComercial(
      actor,
      {
        estado: searchParams.get('estado') ?? undefined,
        empresaId: searchParams.get('empresaId') ?? undefined,
      },
      pagination,
    );
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}
