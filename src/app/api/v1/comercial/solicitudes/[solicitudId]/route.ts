import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';
import { obtenerSolicitudComercial } from '@/modules/portal/requests-service';

export async function GET(
  _request: Request,
  context: { params: Promise<{ solicitudId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { solicitudId } = await context.params;
    const solicitud = await obtenerSolicitudComercial(actor, solicitudId);
    return jsonData(solicitud);
  } catch (error) {
    return toProblemResponse(error);
  }
}
