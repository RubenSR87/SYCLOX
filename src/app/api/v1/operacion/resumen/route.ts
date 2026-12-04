import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';
import { obtenerResumenOperativo } from '@/modules/inicio/dashboard-service';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { searchParams } = new URL(request.url);
    const resumen = await obtenerResumenOperativo(actor, {
      fecha: searchParams.get('fecha') ?? undefined,
      turnoId: searchParams.get('turnoId') ?? undefined,
      prioridad: searchParams.get('prioridad') ?? undefined,
    });
    return jsonData(resumen);
  } catch (error) {
    return toProblemResponse(error);
  }
}
