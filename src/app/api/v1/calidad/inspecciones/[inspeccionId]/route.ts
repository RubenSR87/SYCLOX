import { obtenerInspeccion } from '@/modules/calidad/quality-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';

export async function GET(_request: Request, { params }: { params: Promise<{ inspeccionId: string }> }) {
  try {
    const actor = await requireActorWithAmbito('interno');
    return jsonData(await obtenerInspeccion(actor, (await params).inspeccionId));
  } catch (error) {
    return toProblemResponse(error);
  }
}
