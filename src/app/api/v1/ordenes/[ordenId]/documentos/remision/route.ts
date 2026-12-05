import { NextRequest } from 'next/server';
import { requireActorWithAmbito } from '@/server/auth/guards';
import {
  generateOrdenGuiaRemisionPdf,
  pdfDownloadResponse,
} from '@/server/files/hanex-documents-service';
import { toProblemResponse } from '@/server/http/problem';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ ordenId: string }> },
) {
  try {
    const actor = await requireActorWithAmbito('interno');
    const { ordenId } = await params;
    const sp = request.nextUrl.searchParams;
    const rawQty = sp.get('cantidad');
    const parsedQty = rawQty ? Number(rawQty) : null;
    const result = await generateOrdenGuiaRemisionPdf(actor, ordenId, {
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
      cantidad: parsedQty && Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : null,
    });
    return pdfDownloadResponse(result.filename, result.pdf);
  } catch (error) {
    return toProblemResponse(error);
  }
}
