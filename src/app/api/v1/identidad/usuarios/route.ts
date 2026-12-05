import { listRoleAccounts, updateAdditionalRoles } from '@/modules/identidad/role-admin-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

export async function GET() {
  try {
    return jsonData(await listRoleAccounts(await requireActorWithAmbito('interno')));
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    return jsonData(await updateAdditionalRoles(actor, await readJsonBody(request)));
  } catch (error) {
    return toProblemResponse(error);
  }
}
