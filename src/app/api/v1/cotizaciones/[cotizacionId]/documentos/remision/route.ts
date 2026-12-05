import { NextRequest } from 'next/server';
import { requireActorWithAmbito } from '@/server/auth/guards';
import {
  generateCotizacionGuiaRemisionPdf,
  pdfDownloadResponse,
} from '@/server/files/hanex-documents-service';
import { toProblemResponse } from '@/server/http/problem';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ cotizacionId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { cotizacionId } = await params;
    const sp = request.nextUrl.searchParams;
    const result = await generateCotizacionGuiaRemisionPdf(actor, cotizacionId, {
      destino: sp.get('destino'),
      direccionDestinatario: sp.get('direccionDestinatario'),
      pesoKg: sp.get('pesoKg'),
      conductor: sp.get('conductor'),
      licencia: sp.get('licencia'),
      placa: sp.get('placa'),
      fechaTraslado: sp.get('fechaTraslado'),
      fechaEntrega: sp.get('fechaEntrega'),
      oc: sp.get('oc'),
      motivo: sp.get('motivo'),
      serieNumero: sp.get('serieNumero'),
    });
    return pdfDownloadResponse(result.filename, result.pdf);
  } catch (error) {
    return toProblemResponse(error);
  }
}
