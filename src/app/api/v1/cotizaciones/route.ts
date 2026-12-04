import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import {
  jsonData,
  jsonPaginated,
  parsePagination,
  readJsonBody,
  verifySameOrigin,
} from '@/server/http/response';
import { crearCotizacion, listarCotizaciones } from '@/modules/comercial/quote-service';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarCotizaciones(
      actor,
      {
        estado: searchParams.get('estado') ?? undefined,
        solicitudId: searchParams.get('solicitudId') ?? undefined,
        componenteId: searchParams.get('componenteId') ?? undefined,
      },
      pagination,
    );
    return jsonPaginated(result.items, result.meta);
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const idempotencyKey = extractIdempotencyKey(request, false);
    const body = await readJsonBody<{
      origen?: unknown;
      datos?: unknown;
      fechaPropuesta?: unknown;
      referenciaEmite?: unknown;
    }>(request);
    const result = await crearCotizacion(
      actor,
      {
        origen: body.origen,
        datos: body.datos,
        fechaPropuesta: body.fechaPropuesta,
        referenciaEmite: body.referenciaEmite,
      },
      idempotencyKey,
    );
    return jsonData(result.data, {
      status: result.status,
      location: result.location ?? undefined,
    });
  } catch (error) {
    return toProblemResponse(error);
  }
}
