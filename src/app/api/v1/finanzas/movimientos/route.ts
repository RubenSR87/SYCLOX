import {
  crearMovimientoFinanzas,
  listarMovimientosFinanzas,
} from '@/modules/finanzas/admin-finance-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { extractIdempotencyKey } from '@/server/http/idempotency';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const sp = new URL(request.url).searchParams;
    const data = await listarMovimientosFinanzas(actor, {
      tipo: sp.get('tipo') ?? undefined,
      estado: sp.get('estado') ?? undefined,
      q: sp.get('q') ?? undefined,
    });
    return jsonData(data);
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const body = await readJsonBody<Record<string, unknown>>(request);
    const result = await crearMovimientoFinanzas(
      actor,
      body,
      extractIdempotencyKey(request, false),
    );
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
