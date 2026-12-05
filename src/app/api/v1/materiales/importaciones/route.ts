import { importMaterials } from '@/modules/materiales/import-materials';
import { requireActorWithAmbito, requirePermission } from '@/server/auth/guards';
import { DomainError, toProblemResponse } from '@/server/http/problem';
import { jsonData, verifySameOrigin } from '@/server/http/response';

export async function POST(request: Request) {
  try {
    verifySameOrigin(request);
    const actor = await requireActorWithAmbito('interno');
    requirePermission(actor, 'materiales.importar');
    const length = Number(request.headers.get('content-length'));
    if (!Number.isSafeInteger(length) || length < 1 || length > 1_100_000) {
      throw new DomainError({ status: 413, code: 'ARCHIVO_DEMASIADO_GRANDE', detail: 'El archivo debe pesar como máximo 1 MB.' });
    }
    const form = await request.formData().catch(() => null);
    const file = form?.get('archivo');
    const area = form?.get('area');
    if (!(file instanceof File) || area !== 'materiales') {
      throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail: 'Selecciona Materiales y adjunta un archivo.' });
    }
    let mapping: unknown;
    try { mapping = JSON.parse(String(form?.get('mapping') ?? '{}')); } catch {
      throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail: 'Correspondencia de columnas inválida.' });
    }
    const huella = form?.get('huella');
    const expected = typeof huella === 'string' ? huella : null;
    return jsonData(await importMaterials(actor, file, mapping, expected), { status: expected === null ? 200 : 201 });
  } catch (error) {
    return toProblemResponse(error);
  }
}
