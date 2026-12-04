import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';
import { obtenerComponente } from '@/modules/catalogo/catalog-service';

export async function GET(
  _request: Request,
  context: { params: Promise<{ componenteId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { componenteId } = await context.params;
    const componente = await obtenerComponente(actor, componenteId);
    return jsonData(componente);
  } catch (error) {
    return toProblemResponse(error);
  }
}
