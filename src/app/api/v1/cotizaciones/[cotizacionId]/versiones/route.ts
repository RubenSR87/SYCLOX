import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';
import { crearVersionCotizacion } from '@/modules/comercial/quote-service';

export async function POST(
  request: Request,
  context: { params: Promise<{ cotizacionId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { cotizacionId } = await context.params;
    const idempotencyKey = extractIdempotencyKey(request, false);
    const body = await readJsonBody<{
      versionBaseId?: unknown;
      datos?: unknown;
      fechaPropuesta?: unknown;
    }>(request);

    const result = await crearVersionCotizacion(
      actor,
      cotizacionId,
      {
        versionBaseId: body.versionBaseId,
        datos: body.datos,
        fechaPropuesta: body.fechaPropuesta,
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
