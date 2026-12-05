import { actualizarTrabajadorAdmin } from '@/modules/finanzas/admin-finance-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ trabajadorId: string }> },
) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { trabajadorId } = await context.params;
    const body = await readJsonBody<Record<string, unknown>>(request);
    const data = await actualizarTrabajadorAdmin(actor, trabajadorId, body);
    return jsonData(data);
  } catch (error) {
    return toProblemResponse(error);
  }
}
