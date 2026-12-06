import { obtenerReportePosventa } from '@/modules/posventa/post-sale-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';

export async function GET(
  _request: Request,
  context: { params: Promise<{ reporteId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { reporteId } = await context.params;
    const reporte = await obtenerReportePosventa(actor, reporteId);
    return jsonData(reporte);
  } catch (error) {
    return toProblemResponse(error);
  }
}
