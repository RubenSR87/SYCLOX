import { consultarAsistenciaPeriodo } from '@/modules/finanzas/admin-finance-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const sp = new URL(request.url).searchParams;
    const periodo = sp.get('periodo') || '2026-12';
    const data = await consultarAsistenciaPeriodo(actor, periodo, {
      trabajadorId: sp.get('trabajadorId') ?? undefined,
      estado: sp.get('estado') ?? undefined,
    });
    return jsonData(data);
  } catch (error) {
    return toProblemResponse(error);
  }
}
