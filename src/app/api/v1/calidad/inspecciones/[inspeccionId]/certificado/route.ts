import { vincularCertificado } from '@/modules/calidad/quality-service';
import { requireActorWithAmbito } from '@/server/auth/guards';
import { MAX_FILE_BYTES, validateUploadedFiles } from '@/server/files/file-service';
import { DomainError, toProblemResponse } from '@/server/http/problem';
import { jsonData, readJsonBody, verifySameOrigin } from '@/server/http/response';

export async function PUT(request: Request, { params }: { params: Promise<{ inspeccionId: string }> }) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    const { inspeccionId } = await params;
    if (request.headers.get('content-type')?.startsWith('multipart/form-data')) {
      const form = await request.formData().catch(() => null);
      const files = form?.getAll('archivos') ?? [];
      if (form?.has('archivo')) files.push(form.get('archivo')!);
      const [file] = files;
      if (files.length !== 1 || !(file instanceof File)) {
        throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail: 'Adjunta un certificado.' });
      }
      let expected: unknown = Number(form?.get('versionEsperada'));
      if (form?.has('datos')) {
        try {
          expected = JSON.parse(String(form.get('datos')))?.versionEsperada;
        } catch {
          throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail: 'Metadatos del certificado inválidos.' });
        }
      }
      const [upload] = await validateUploadedFiles([file], {
        allowedMimes: ['application/pdf', 'image/png', 'image/jpeg'], maxFiles: 1, maxTotalBytes: MAX_FILE_BYTES,
      });
      return jsonData(await vincularCertificado(actor, inspeccionId, expected, { upload }));
    }
    const body = await readJsonBody(request);
    return jsonData(await vincularCertificado(actor, inspeccionId, body.versionEsperada, {
      archivoId: typeof body.archivoId === 'string' ? body.archivoId : '',
    }));
  } catch (error) {
    return toProblemResponse(error);
  }
}
