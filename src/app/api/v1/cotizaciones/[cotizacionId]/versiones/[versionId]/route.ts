import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';
import { obtenerVersionCotizacion } from '@/modules/comercial/quote-service';

export async function GET(
  _request: Request,
  context: { params: Promise<{ cotizacionId: string; versionId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { cotizacionId, versionId } = await context.params;
    const version = await obtenerVersionCotizacion(actor, cotizacionId, versionId);
    return jsonData(version);
  } catch (error) {
    return toProblemResponse(error);
  }
}
