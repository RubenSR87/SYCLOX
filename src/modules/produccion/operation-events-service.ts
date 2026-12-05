import { randomUUID } from 'node:crypto';
import type { Actor } from '@/server/auth/actor';
import { hasPermission, requirePermission } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type { SycloxDatabase } from '@/server/db/types';
import { hashPayload, runIdempotentTransaction } from '@/server/http/idempotency';
import { DomainError } from '@/server/http/problem';
import { paginateSlice, type PaginationParams } from '@/server/http/response';
import { computeEffectiveMinutes, type EstadoOperacion, type EventoOperacion, type TipoEventoOperacion } from './execution-port';
import { requireScopedOrder } from './orders-service';

const transitions: Record<EstadoOperacion, readonly TipoEventoOperacion[]> = {
  pendiente: ['inicio'],
  en_curso: ['pausa', 'finalizacion'],
  pausada: ['reanudacion', 'finalizacion'],
  finalizada: [],
};
const states: Record<TipoEventoOperacion, EstadoOperacion> = {
  inicio: 'en_curso', pausa: 'pausada', reanudacion: 'en_curso', finalizacion: 'finalizada',
};

function findOperation(db: SycloxDatabase, actor: Actor, id: string, read: boolean) {
  const operation = db.operaciones.find((item) => item.id === id);
  if (!operation) throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'Operación no disponible.' });
  const order = requireScopedOrder(db, actor, operation.ordenId);
  const supervises = read && (hasPermission(actor, 'produccion.supervision.leer') || hasPermission(actor, 'produccion.programar') || hasPermission(actor, 'produccion.avances.ajustar'));
  if (operation.operarioId !== actor.usuarioId && !supervises) {
    throw new DomainError({ status: 403, code: 'ACCESO_DENEGADO', detail: 'La operación no está asignada a tu cuenta.' });
  }
  return { operation, order };
}

export function operationClock(db: SycloxDatabase, id: string) {
  const eventos = (db.eventosOperacion ?? []).filter((item) => item.operacionId === id);
  const last = eventos.at(-1);
  return {
    eventos, estado: last ? states[last.tipo] : 'pendiente' as const,
    version: eventos.length + 1,
    tiempoEfectivoMin: computeEffectiveMinutes(eventos, Date.now()),
  };
}

export async function listOperationEvents(actor: Actor, id: string, pagination: PaginationParams) {
  requirePermission(actor, 'produccion.avances.leer');
  const db = await readState();
  findOperation(db, actor, id, true);
  const { eventos, ...clock } = operationClock(db, id);
  const { items, meta } = paginateSlice(eventos, pagination);
  return { items, meta: { ...meta, ...clock } };
}

export async function recordOperationEvent(actor: Actor, id: string, input: Record<string, unknown>, key: string) {
  requirePermission(actor, 'produccion.eventos.crear');
  const { tipo, versionEsperada } = input;
  if ((tipo !== 'inicio' && tipo !== 'pausa' && tipo !== 'reanudacion' && tipo !== 'finalizacion') ||
      typeof versionEsperada !== 'number' || !Number.isSafeInteger(versionEsperada) || versionEsperada < 1) {
    throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail: 'Tipo o versión de evento inválidos.' });
  }
  return runIdempotentTransaction({
    actorId: actor.usuarioId, ambito: actor.ambito, method: 'POST', resourceKey: `operaciones/${id}/eventos`,
    idempotencyKey: key, payloadHash: hashPayload({ tipo, versionEsperada }),
    authorize: (db) => { findOperation(db, actor, id, false); },
    execute(db) {
      const { operation, order } = findOperation(db, actor, id, false);
      const clock = operationClock(db, id);
      if (clock.version !== versionEsperada) {
        throw new DomainError({ status: 409, code: 'VERSION_DESACTUALIZADA', detail: 'Recarga el estado de la operación.' });
      }
      if (order.estado === 'entregada' || !transitions[clock.estado].includes(tipo)) {
        throw new DomainError({ status: 409, code: 'ESTADO_NO_PERMITE', detail: 'La transición requiere un estado compatible.' });
      }
      if (tipo === 'inicio' || tipo === 'reanudacion') {
        const predecessor = db.operaciones
          .filter((row) => row.ordenId === order.id && row.secuencia < operation.secuencia)
          .sort((a, b) => b.secuencia - a.secuencia)[0];
        if (predecessor) {
          const predCompletadas = Math.max(0, predecessor.cantidadObjetivo - predecessor.saldo);
          const opCompletadas = Math.max(0, operation.cantidadObjetivo - operation.saldo);
          if (predCompletadas <= opCompletadas) {
            const predProc = db.procesos.find((p) => p.id === predecessor.procesoId)?.nombre ?? predecessor.procesoId;
            const predOperario = db.usuarios.find((u) => u.id === predecessor.operarioId)?.nombre ?? predecessor.operarioId;
            throw new DomainError({
              status: 409,
              code: 'ESTADO_NO_PERMITE',
              detail: `No puedes iniciar esta estación todavía: la operación anterior (Sec. ${predecessor.secuencia} · ${predProc}, asignada a ${predOperario}) tiene ${predCompletadas} de ${predecessor.cantidadObjetivo} pieza(s) procesadas.`,
            });
          }
        }
      }
      if (tipo === 'finalizacion' && operation.saldo !== 0) {
        throw new DomainError({
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: `No puedes finalizar la operación mientras queden ${operation.saldo} pieza(s) pendiente(s) por registrar (saldo: ${operation.saldo} de ${operation.cantidadObjetivo}). Registra primero las piezas procesadas.`,
        });
      }
      const evento: EventoOperacion = {
        id: `evento-${randomUUID()}`, operacionId: id, tipo, secuencia: clock.version,
        ocurridoEn: new Date().toISOString(), actorId: actor.usuarioId,
      };
      (db.eventosOperacion ??= []).push(evento);
      if (order.estado === 'programada' && tipo === 'inicio') order.estado = 'en_produccion';
      if (tipo === 'finalizacion' && order.operacionFinalId === id) order.estado = 'pendiente_calidad';
      order.version++;
      order.actualizadaPor = actor.usuarioId;
      order.actualizadaEn = evento.ocurridoEn;
      const updated = operationClock(db, id);
      return { status: 201, data: { evento, estado: updated.estado, version: updated.version, tiempoEfectivoMin: updated.tiempoEfectivoMin } };
    },
  });
}
