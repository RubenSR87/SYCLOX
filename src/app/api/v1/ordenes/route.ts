import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, jsonPaginated, parsePagination, readJsonBody, verifySameOrigin } from '@/server/http/response';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { crearOrden, listarOrdenes } from '@/modules/produccion/orders-service';

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const key = extractIdempotencyKey(request, true)!;
    const result = await crearOrden(actor, await readJsonBody(request), key);
    return jsonData(result.data, { status: result.status, location: result.location ?? undefined });
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarOrdenes(
      actor,
      {
        estado: searchParams.get('estado') ?? undefined,
        desde: searchParams.get('desde') ?? undefined,
        hasta: searchParams.get('hasta') ?? undefined,
        prioridad: searchParams.get('prioridad') ?? undefined,
      },
      pagination,
    );
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}
