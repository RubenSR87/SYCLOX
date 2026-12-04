import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';
import { obtenerCotizacionPortal } from '@/modules/portal/portal-service';

export async function GET(
  _request: Request,
  context: { params: Promise<{ cotizacionId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('cliente');
    const { cotizacionId } = await context.params;
    const cotizacion = await obtenerCotizacionPortal(actor, cotizacionId);
    return jsonData(cotizacion);
  } catch (error) {
    return toProblemResponse(error);
  }
}
