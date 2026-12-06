import {
  crearReportePortal,
  listarReportesPortal,
  readMultipartReportPayload,
} from '@/modules/posventa/post-sale-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import {
  jsonData,
  jsonPaginated,
  parsePagination,
  verifySameOrigin,
} from '@/server/http/response';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('cliente');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarReportesPortal(
      actor,
      { estado: searchParams.get('estado') ?? undefined },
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
    const actor = await requireActorWithAmbito('cliente');
    const idempotencyKey = extractIdempotencyKey(request, true)!;
    const { rawDatos, files } = await readMultipartReportPayload(request);

    const result = await crearReportePortal(actor, rawDatos, files, idempotencyKey);
    return jsonData(result.data, { status: result.status, location: result.location });
  } catch (error) {
    return toProblemResponse(error);
  }
}
