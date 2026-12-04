import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';
import { obtenerCotizacion } from '@/modules/comercial/quote-service';

export async function GET(
  _request: Request,
  context: { params: Promise<{ cotizacionId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { cotizacionId } = await context.params;
    const cotizacion = await obtenerCotizacion(actor, cotizacionId);
    return jsonData(cotizacion);
  } catch (error) {
    return toProblemResponse(error);
  }
}
