import { NextResponse } from 'next/server';
import { requireActor } from '@/server/auth/guards';
import { readAuthorizedFile } from '@/server/files/file-service';
import { toProblemResponse } from '@/server/http/problem';
import { privateHeaders } from '@/server/http/response';

export async function GET(
  request: Request,
  context: { params: Promise<{ archivoId: string }> },
) {
  try {
    const actor = await requireActor();
    const { archivoId } = await context.params;
    const operacionId = new URL(request.url).searchParams.get('operacionId') ?? undefined;
    const { archivo, content } = await readAuthorizedFile(actor, archivoId, operacionId);

    const headers = privateHeaders({
      'Content-Type': archivo.tipoMime,
      'Content-Length': String(content.byteLength),
      'Content-Disposition': `attachment; filename="${archivo.nombreSeguro.replace(/"/g, '')}"`,
      'X-Content-Type-Options': 'nosniff',
    });

    return new NextResponse(new Uint8Array(content), { status: 200, headers });
  } catch (error) {
    return toProblemResponse(error);
  }
}
