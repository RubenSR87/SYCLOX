import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { DomainError, toProblemResponse } from '@/server/http/problem';
import {
  jsonData,
  jsonPaginated,
  parsePagination,
  verifySameOrigin,
} from '@/server/http/response';
import { crearSolicitudPortal, listarSolicitudesPortal } from '@/modules/portal/requests-service';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('cliente');
    const { searchParams } = new URL(request.url);
    const pagination = parsePagination(searchParams);
    const result = await listarSolicitudesPortal(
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

    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      throw new DomainError({
        status: 415,
        code: 'FORMATO_NO_ADMITIDO',
        detail: 'La solicitud debe enviarse como multipart/form-data con la parte datos y archivos opcionales.',
      });
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new DomainError({
        status: 400,
        code: 'PETICION_INVALIDA',
        detail: 'El formulario multipart no pudo ser leído.',
      });
    }

    const datosPart = formData.get('datos');
    if (typeof datosPart !== 'string') {
      throw new DomainError({
        status: 400,
        code: 'PETICION_INVALIDA',
        detail: 'Falta la parte JSON "datos" en el formulario multipart.',
      });
    }

    let rawDatos: unknown;
    try {
      rawDatos = JSON.parse(datosPart);
    } catch {
      throw new DomainError({
        status: 400,
        code: 'PETICION_INVALIDA',
        detail: 'La parte "datos" no contiene JSON válido.',
      });
    }

    const files = formData
      .getAll('archivos')
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    const result = await crearSolicitudPortal(actor, rawDatos, files, idempotencyKey);
    return jsonData(result.data, { status: result.status, location: result.location });
  } catch (error) {
    return toProblemResponse(error);
  }
}
