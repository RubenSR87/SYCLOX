import { NextRequest } from 'next/server';
import { requireActor } from '@/server/auth/guards';
import {
  generateCotizacionComprobantePdf,
  pdfDownloadResponse,
} from '@/server/files/hanex-documents-service';
import { toProblemResponse } from '@/server/http/problem';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ cotizacionId: string }> },
) {
  try {
    const actor = await requireActor();
    const { cotizacionId } = await params;
    const sp = request.nextUrl.searchParams;
    const result = await generateCotizacionComprobantePdf(actor, cotizacionId, {
      versionId: sp.get('versionId'),
      tipo: sp.get('tipo'),
      formaPago: sp.get('formaPago'),
      condicionPago: sp.get('condicionPago'),
      direccion: sp.get('direccion'),
      tiempoEntrega: sp.get('tiempoEntrega'),
    });
    return pdfDownloadResponse(result.filename, result.pdf);
  } catch (error) {
    return toProblemResponse(error);
  }
}
