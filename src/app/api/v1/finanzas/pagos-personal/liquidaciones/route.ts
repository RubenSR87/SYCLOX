import { transicionarLiquidacionPersonal } from '@/modules/finanzas/admin-finance-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const body = await readJsonBody<Record<string, unknown>>(request);
    const result = await transicionarLiquidacionPersonal(
      actor,
      body,
      extractIdempotencyKey(request, false),
    );
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
