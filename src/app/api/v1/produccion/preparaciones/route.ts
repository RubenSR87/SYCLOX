import { listTechnical, technicalCommand, technicalDocument } from '@/modules/produccion/technical-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { toProblemResponse } from '@/server/http/problem';
import { jsonData, privateHeaders, readJsonBody, verifySameOrigin } from '@/server/http/response';

export async function GET(request: Request) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const query = new URL(request.url).searchParams;
    const document = query.get('documento');
    if (document) return new Response(new Uint8Array(await technicalDocument(actor, document, query.get('operacion') ?? undefined)), {
      headers: privateHeaders({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="plano-tecnico.pdf"', 'X-Content-Type-Options': 'nosniff' }),
    });
    return jsonData(await listTechnical(actor, query.get('orden') ?? ''));
  } catch (error) {
    return toProblemResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    return jsonData(await technicalCommand(await requireActorWithAmbito('interno'), await readJsonBody(request)));
  } catch (error) {
    return toProblemResponse(error);
  }
}
