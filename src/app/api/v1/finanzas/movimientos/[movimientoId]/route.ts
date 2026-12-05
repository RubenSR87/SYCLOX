import {
  actualizarMovimientoFinanzas,
  obtenerMovimientoFinanzas,
} from '@/modules/finanzas/admin-finance-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

export async function GET(
  _request: Request,
  context: { params: Promise<{ movimientoId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { movimientoId } = await context.params;
    const data = await obtenerMovimientoFinanzas(actor, movimientoId);
    return jsonData(data);
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ movimientoId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { movimientoId } = await context.params;
    const body = await readJsonBody<Record<string, unknown>>(request);
    const data = await actualizarMovimientoFinanzas(actor, movimientoId, body);
    return jsonData(data);
  } catch (error) {
    return toProblemResponse(error);
  }
}
