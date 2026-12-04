import { regularizarInspeccion } from '@/modules/calidad/quality-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';
import { extractIdempotencyKey } from '@/server/http/idempotency';

export async function POST(request: Request, { params }: { params: Promise<{ inspeccionId: string }> }) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const result = await regularizarInspeccion(actor, (await params).inspeccionId, await readJsonBody(request), extractIdempotencyKey(request, false));
    return jsonData(result.data, { status: result.status });
  } catch (error) {
    return toProblemResponse(error);
  }
}
