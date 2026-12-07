import { listarPagosPersonalPeriodo } from '@/modules/finanzas/admin-finance-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const periodo = new URL(request.url).searchParams.get('periodo') || '2026-12';
    const data = await listarPagosPersonalPeriodo(actor, periodo);
    return jsonData(data);
  } catch (error) {
    return toProblemResponse(error);
  }
}
