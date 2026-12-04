import { createHash } from 'node:crypto';
import type { SycloxDatabase } from '../db/types';
import { withTransaction } from '../db/storage';
import { DomainError } from './problem';

export interface IdempotentResult<T> {
  status: number;
  data: T;
  location?: string | null;
}

export function hashPayload(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function extractIdempotencyKey(request: Request, required: boolean): string | null {
  const key = request.headers.get('idempotency-key')?.trim() ?? '';
  if (!key) {
    if (required) {
      throw new DomainError({
        status: 422,
        code: 'DATOS_INVALIDOS',
        detail: 'La cabecera Idempotency-Key es obligatoria para esta operación.',
        errors: [{ campo: 'Idempotency-Key', mensaje: 'Cabecera requerida.' }],
      });
    }
    return null;
  }
  if (key.length > 160) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'La cabecera Idempotency-Key supera la longitud máxima permitida.',
      errors: [{ campo: 'Idempotency-Key', mensaje: 'Máximo 160 caracteres.' }],
    });
  }
  return key;
}

export async function runIdempotentTransaction<T>(options: {
  actorId: string;
  ambito: string;
  method: string;
  resourceKey: string;
  idempotencyKey: string | null;
  payloadHash: string;
  authorize?: (db: SycloxDatabase) => void;
  execute: (db: SycloxDatabase) => IdempotentResult<T> | Promise<IdempotentResult<T>>;
}): Promise<IdempotentResult<T>> {
  const { actorId, ambito, method, resourceKey, idempotencyKey, payloadHash, execute } = options;

  return withTransaction(async (db) => {
    options.authorize?.(db);
    if (idempotencyKey) {
      const claveCompuesta = `${actorId}|${ambito}|${method.toUpperCase()}|${resourceKey}|${idempotencyKey}`;
      const existing = db.idempotencia.find((entry) => entry.claveCompuesta === claveCompuesta);
      if (existing) {
        if (existing.hashEntrada !== payloadHash) {
          throw new DomainError({
            status: 409,
            code: 'CLAVE_REUTILIZADA',
            detail: 'La clave de idempotencia ya fue utilizada con datos diferentes.',
          });
        }
        return {
          status: existing.status,
          data: existing.body as T,
          location: existing.location,
        };
      }

      const result = await execute(db);
      db.idempotencia.push({
        claveCompuesta,
        hashEntrada: payloadHash,
        status: result.status,
        body: result.data,
        location: result.location ?? null,
        creadoEn: new Date().toISOString(),
      });
      return result;
    }

    return execute(db);
  });
}
