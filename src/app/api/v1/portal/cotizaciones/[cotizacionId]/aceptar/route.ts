import { aceptarCotizacionPortal } from '@/modules/portal/portal-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, verifySameOrigin } from '@/server/http/response';

export async function POST(
  request: Request,
  context: { params: Promise<{ cotizacionId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('cliente');
    const { cotizacionId } = await context.params;
    const result = await aceptarCotizacionPortal(
      actor,
      cotizacionId,
      extractIdempotencyKey(request, false),
    );
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
