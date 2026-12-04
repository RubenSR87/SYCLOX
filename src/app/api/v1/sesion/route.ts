import { toPublicSession } from '@/server/auth/actor';
import { requireActor } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData } from '@/server/http/response';

export async function GET() {
  try {
    const actor = await requireActor();
    return jsonData(toPublicSession(actor));
  } catch (error) {
    return toProblemResponse(error);
  }
}
