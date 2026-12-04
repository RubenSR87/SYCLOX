import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';
import { calcularPreviewCotizacion } from '@/modules/comercial/quote-service';

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const body = await readJsonBody<{ origen?: unknown; datos?: unknown }>(request);
    const result = await calcularPreviewCotizacion(actor, {
      origen: body.origen,
      datos: body.datos,
    });
    return jsonData(result);
  } catch (error) {
    return toProblemResponse(error);
  }
}
