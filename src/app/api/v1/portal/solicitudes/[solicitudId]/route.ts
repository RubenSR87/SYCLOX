import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';
import { obtenerSolicitudPortal } from '@/modules/portal/requests-service';

export async function GET(
  _request: Request,
  context: { params: Promise<{ solicitudId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('cliente');
    const { solicitudId } = await context.params;
    const solicitud = await obtenerSolicitudPortal(actor, solicitudId);
    return jsonData(solicitud);
  } catch (error) {
    return toProblemResponse(error);
  }
}
