import { randomUUID } from 'node:crypto';
import { effectiveCompanyIds } from '@/server/db/rbac-demo';
import { resolveEffectivePermissions } from '@/server/auth/permissions';
import type { Actor } from '@/server/auth/actor';
import {
  assertEmpresaScope,
  canAccessEmpresa,
  hasPermission,
  requirePermission,
} from '@/server/auth/guards';
import { readState, withTransaction } from '@/server/db/storage';
import type {
  OperacionRecord,
  PrioridadOrden,
  SycloxDatabase,
} from '@/server/db/types';
import { DomainError, type FieldError } from '@/server/http/problem';
import { findOrdenByIdOrNumero } from './orders-service';

export interface OperacionProgramacionEntrada {
  id?: string;
  secuencia: number;
  procesoId: string;
  maquinaId: string;
  operarioId: string;
  fecha: string;
  turnoId?: string | null;
  inicio?: string | null;
  fin?: string | null;
}

export interface OperacionVista {
  id: string;
  ordenId: string;
  secuencia: number;
  procesoId: string;
  procesoNombre: string;
  maquinaId: string;
  maquinaNombre: string;
  operarioId: string;
  operarioNombre: string;
  fecha: string;
  turnoId: string | null;
  turnoNombre: string | null;
  inicio: string | null;
  fin: string | null;
  cantidadObjetivo: number;
  saldo: number;
  tieneAvances: boolean;
}

export interface ProgramacionVista {
  ordenId: string;
  numeroOrden: string;
  estadoOrden: string;
  prioridad: PrioridadOrden;
  fechaPrevista: string | null;
  version: number;
  operaciones: OperacionVista[];
  opciones: {
    procesos: { id: string; nombre: string }[];
    maquinas: { id: string; nombre: string; area: string }[];
    operarios: { id: string; nombre: string }[];
    turnos: { id: string; nombre: string; horaInicio: string; horaFin: string }[];
  };
}

export interface ConflictoProgramacion {
  recursoTipo: 'maquina' | 'operario';
  recursoId: string;
  recursoNombre: string;
  fecha: string;
  turnoId: string | null;
  referencia: string | null;
  mensaje: string;
}

function toTimeRangeMs(
  db: SycloxDatabase,
  op: { fecha: string; turnoId: string | null; inicio: string | null; fin: string | null },
): { start: number; end: number } {
  if (op.inicio && op.fin) {
    return {
      start: new Date(op.inicio).getTime(),
      end: new Date(op.fin).getTime(),
    };
  }
  if (op.turnoId) {
    const turno = db.turnos.find((t) => t.id === op.turnoId);
    if (turno) {
      const start = new Date(`${op.fecha}T${turno.horaInicio}:00.000Z`).getTime();
      const end = new Date(`${op.fecha}T${turno.horaFin}:00.000Z`).getTime();
      return { start, end: end > start ? end : end + 86_400_000 };
    }
  }
  return {
    start: new Date(`${op.fecha}T00:00:00.000Z`).getTime(),
    end: new Date(`${op.fecha}T00:00:00.000Z`).getTime() + 86_400_000,
  };
}

function rangesOverlap(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

function eligibleOperators(db: SycloxDatabase, companyId: string) {
  const activeCompanies = db.empresas.filter((company) => company.activa).map((company) => company.id);
  return db.usuarios.filter((user) => user.habilitado && user.ambito === 'interno' &&
    resolveEffectivePermissions(user).includes('produccion.eventos.crear') &&
    effectiveCompanyIds(user, activeCompanies).includes(companyId));
}

function toOperacionVista(db: SycloxDatabase, op: OperacionRecord): OperacionVista {
  return {
    id: op.id,
    ordenId: op.ordenId,
    secuencia: op.secuencia,
    procesoId: op.procesoId,
    procesoNombre: db.procesos.find((p) => p.id === op.procesoId)?.nombre ?? op.procesoId,
    maquinaId: op.maquinaId,
    maquinaNombre: db.maquinas.find((m) => m.id === op.maquinaId)?.nombre ?? op.maquinaId,
    operarioId: op.operarioId,
    operarioNombre: db.usuarios.find((u) => u.id === op.operarioId)?.nombre ?? op.operarioId,
    fecha: op.fecha,
    turnoId: op.turnoId,
    turnoNombre: op.turnoId ? db.turnos.find((t) => t.id === op.turnoId)?.nombre ?? op.turnoId : null,
    inicio: op.inicio,
    fin: op.fin,
    cantidadObjetivo: op.cantidadObjetivo,
    saldo: op.saldo,
    tieneAvances: op.tieneAvances,
  };
}

function buildProgramacionResponse(db: SycloxDatabase, ordenId: string): ProgramacionVista {
  const orden = db.ordenes.find((o) => o.id === ordenId)!;
  const operaciones = db.operaciones
    .filter((op) => op.ordenId === orden.id)
    .sort((a, b) => a.secuencia - b.secuencia || a.id.localeCompare(b.id))
    .map((op) => toOperacionVista(db, op));

  return {
    ordenId: orden.id,
    numeroOrden: orden.numeroOrden,
    estadoOrden: orden.estado,
    prioridad: orden.prioridad,
    fechaPrevista: orden.fechaPrevista,
    version: orden.version,
    operaciones,
    opciones: {
      procesos: db.procesos.map((p) => ({ id: p.id, nombre: p.nombre })),
      maquinas: db.maquinas.map((m) => ({ id: m.id, nombre: m.nombre, area: m.area })),
      operarios: eligibleOperators(db, orden.empresaId)
        .map((u) => ({ id: u.id, nombre: u.nombre })),
      turnos: db.turnos.map((t) => ({
        id: t.id,
        nombre: t.nombre,
        horaInicio: t.horaInicio,
        horaFin: t.horaFin,
      })),
    },
  };
}

export async function obtenerProgramacion(
  actor: Actor,
  ordenIdOrNumero: string,
): Promise<ProgramacionVista> {
  requirePermission(actor, 'produccion.programacion.leer');
  const db = await readState();
  const orden = findOrdenByIdOrNumero(db, ordenIdOrNumero);
  if (!orden) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La orden de fabricación solicitada no existe.',
    });
  }
  assertEmpresaScope(actor, orden.empresaId);
  return buildProgramacionResponse(db, orden.id);
}

export async function guardarProgramacion(
  actor: Actor,
  ordenIdOrNumero: string,
  body: {
    operaciones: unknown;
    prioridad?: unknown;
    fechaPrevista?: unknown;
    versionEsperada: unknown;
    confirmarConflicto?: unknown;
    motivo?: unknown;
  },
): Promise<{ programacion: ProgramacionVista; conflictos: ConflictoProgramacion[] }> {
  requirePermission(actor, 'produccion.programar');

  const versionEsperada =
    typeof body.versionEsperada === 'number' ? body.versionEsperada : Number(body.versionEsperada);
  if (!Number.isInteger(versionEsperada) || versionEsperada < 1) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'El campo versionEsperada es obligatorio.',
      errors: [{ campo: 'versionEsperada', mensaje: 'Entero positivo requerido.' }],
    });
  }

  const rawOps = Array.isArray(body.operaciones) ? body.operaciones : null;
  if (!rawOps || rawOps.length === 0) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Debe especificar al menos una operación programada.',
      errors: [{ campo: 'operaciones', mensaje: 'Se requiere al menos una operación.' }],
    });
  }

  const prioridad =
    body.prioridad === 'alta' || body.prioridad === 'normal' ? body.prioridad : null;
  if (!prioridad) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'La prioridad debe ser normal o alta.',
      errors: [{ campo: 'prioridad', mensaje: 'Prioridad inválida.' }],
    });
  }

  const fechaPrevista =
    body.fechaPrevista === null || body.fechaPrevista === undefined || body.fechaPrevista === ''
      ? null
      : typeof body.fechaPrevista === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.fechaPrevista.trim())
        ? body.fechaPrevista.trim()
        : undefined;
  if (fechaPrevista === undefined) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'La fechaPrevista debe tener formato YYYY-MM-DD.',
      errors: [{ campo: 'fechaPrevista', mensaje: 'Formato YYYY-MM-DD requerido.' }],
    });
  }

  const confirmarConflicto = body.confirmarConflicto === true;
  const motivo = typeof body.motivo === 'string' ? body.motivo.trim() : '';

  return withTransaction((db) => {
    const orden = findOrdenByIdOrNumero(db, ordenIdOrNumero);
    if (!orden) {
      throw new DomainError({
        status: 404,
        code: 'RECURSO_NO_DISPONIBLE',
        detail: 'La orden de fabricación solicitada no existe.',
      });
    }
    assertEmpresaScope(actor, orden.empresaId);

    if (orden.estado === 'entregada') {
      throw new DomainError({
        status: 409,
        code: 'ESTADO_NO_PERMITE',
        detail: 'Una orden entregada no admite cambios de programación.',
      });
    }

    if (orden.version !== versionEsperada) {
      throw new DomainError({
        status: 409,
        code: 'VERSION_DESACTUALIZADA',
        detail: 'La orden fue modificada por otro usuario. Recarga antes de guardar.',
      });
    }

    const errors: FieldError[] = [];
    const eligibleIds = new Set(eligibleOperators(db, orden.empresaId).map((user) => user.id));
    const seenSequences = new Set<number>();
    const seenIds = new Set<string>();
    const parsedOps: Array<
      OperacionProgramacionEntrada & {
        resolvedId: string;
        turnoId: string | null;
        inicio: string | null;
        fin: string | null;
      }
    > = [];

    for (let i = 0; i < rawOps.length; i++) {
      const item = rawOps[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errors.push({ campo: `operaciones[${i}]`, mensaje: 'Operación inválida.' });
        continue;
      }
      const op = item as Record<string, unknown>;
      const id = typeof op.id === 'string' && op.id.trim() ? op.id.trim() : undefined;
      if (id) {
        if (seenIds.has(id)) errors.push({ campo: `operaciones[${i}].id`, mensaje: 'La operación está repetida.' });
        seenIds.add(id);
      }
      const secuencia = typeof op.secuencia === 'number' ? op.secuencia : Number(op.secuencia);
      if (!Number.isInteger(secuencia) || secuencia < 1) {
        errors.push({
          campo: `operaciones[${i}].secuencia`,
          mensaje: 'La secuencia debe ser un entero positivo.',
        });
      } else if (seenSequences.has(secuencia)) {
        errors.push({
          campo: `operaciones[${i}].secuencia`,
          mensaje: 'No se pueden repetir números de secuencia.',
        });
      } else {
        seenSequences.add(secuencia);
      }

      const procesoId = typeof op.procesoId === 'string' ? op.procesoId.trim() : '';
      if (!db.procesos.some((p) => p.id === procesoId)) {
        errors.push({ campo: `operaciones[${i}].procesoId`, mensaje: 'Proceso desconocido.' });
      }

      const maquinaId = typeof op.maquinaId === 'string' ? op.maquinaId.trim() : '';
      if (!db.maquinas.some((m) => m.id === maquinaId)) {
        errors.push({ campo: `operaciones[${i}].maquinaId`, mensaje: 'Máquina desconocida.' });
      }

      const operarioId = typeof op.operarioId === 'string' ? op.operarioId.trim() : '';
      if (!eligibleIds.has(operarioId)) {
        errors.push({ campo: `operaciones[${i}].operarioId`, mensaje: 'Operario no válido.' });
      }

      const fecha = typeof op.fecha === 'string' ? op.fecha.trim() : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        errors.push({
          campo: `operaciones[${i}].fecha`,
          mensaje: 'La fecha debe tener formato YYYY-MM-DD.',
        });
      }

      const turnoId =
        typeof op.turnoId === 'string' && op.turnoId.trim() ? op.turnoId.trim() : null;
      if (turnoId && !db.turnos.some((t) => t.id === turnoId)) {
        errors.push({ campo: `operaciones[${i}].turnoId`, mensaje: 'Turno desconocido.' });
      }

      const inicio = typeof op.inicio === 'string' && op.inicio.trim() ? op.inicio.trim() : null;
      const fin = typeof op.fin === 'string' && op.fin.trim() ? op.fin.trim() : null;
      if ((inicio && !fin) || (!inicio && fin)) {
        errors.push({
          campo: `operaciones[${i}].inicio`,
          mensaje: 'El intervalo horario requiere inicio y fin.',
        });
      } else if (inicio && fin) {
        const tStart = new Date(inicio).getTime();
        const tEnd = new Date(fin).getTime();
        if (Number.isNaN(tStart) || Number.isNaN(tEnd) || tStart >= tEnd) {
          errors.push({
            campo: `operaciones[${i}].fin`,
            mensaje: 'El instante de fin debe ser posterior al de inicio.',
          });
        }
      }

      parsedOps.push({
        id,
        resolvedId: id ?? `op-${randomUUID()}`,
        secuencia,
        procesoId,
        maquinaId,
        operarioId,
        fecha,
        turnoId,
        inicio,
        fin,
      });
    }

    if (errors.length > 0) {
      throw new DomainError({
        status: 422,
        code: 'DATOS_INVALIDOS',
        detail: 'La programación contiene referencias o campos inválidos.',
        errors,
      });
    }

    parsedOps.sort((a, b) => a.secuencia - b.secuencia);

    // Regla tras el primer avance: preservar operaciones con historial y operación final
    const existingOps = db.operaciones.filter((op) => op.ordenId === orden.id);
    const clockIds = new Set((db.eventosOperacion ?? []).map((event) => event.operacionId));
    const instructionIds = new Set((db.instruccionesOperacion ?? []).map((entry) => entry.operacionId));
    const hasHistory = (op: OperacionRecord) => op.tieneAvances || clockIds.has(op.id) || instructionIds.has(op.id);
    const hasAnyProgress = existingOps.some(hasHistory);
    if (hasAnyProgress) {
      const incomingIds = new Set(parsedOps.map((op) => op.resolvedId));
      const deletedWithHistory = existingOps.some(
        (op) => hasHistory(op) && !incomingIds.has(op.id),
      );
      if (deletedWithHistory) {
        throw new DomainError({
          status: 409,
          code: 'PROGRAMACION_CON_HISTORIAL',
          detail: 'No se puede eliminar una operación que ya tiene avances registrados.',
        });
      }
      if (existingOps.some((op) => clockIds.has(op.id) && parsedOps.some((next) =>
        next.resolvedId === op.id && (next.operarioId !== op.operarioId || next.maquinaId !== op.maquinaId ||
          next.procesoId !== op.procesoId || next.secuencia !== op.secuencia),
      ))) {
        throw new DomainError({ status: 409, code: 'PROGRAMACION_CON_HISTORIAL', detail: 'La operación con eventos conserva su responsable, máquina y secuencia.' });
      }

      const newFinalOpId = parsedOps[parsedOps.length - 1]?.resolvedId ?? null;
      if (orden.operacionFinalId && newFinalOpId !== orden.operacionFinalId) {
        throw new DomainError({
          status: 409,
          code: 'PROGRAMACION_CON_HISTORIAL',
          detail: 'No se puede cambiar la operación que determina el saldo final tras el primer avance.',
        });
      }
    }

    // Detección de solapes dentro de la orden y contra otras órdenes activas
    const conflictos: ConflictoProgramacion[] = [];
    const activeOrderIds = new Set(
      db.ordenes.filter((o) => o.id !== orden.id && o.estado !== 'entregada').map((o) => o.id),
    );
    const otherOps = db.operaciones.filter((op) => activeOrderIds.has(op.ordenId));

    for (let i = 0; i < parsedOps.length; i++) {
      const candidate = parsedOps[i];
      const candRange = toTimeRangeMs(db, candidate);

      // Contra otras operaciones en la misma programación
      for (let j = i + 1; j < parsedOps.length; j++) {
        const peer = parsedOps[j];
        const peerRange = toTimeRangeMs(db, peer);
        if (!rangesOverlap(candRange, peerRange)) continue;

        if (candidate.maquinaId === peer.maquinaId) {
          const maqName =
            db.maquinas.find((m) => m.id === candidate.maquinaId)?.nombre ?? candidate.maquinaId;
          conflictos.push({
            recursoTipo: 'maquina',
            recursoId: candidate.maquinaId,
            recursoNombre: maqName,
            fecha: candidate.fecha,
            turnoId: candidate.turnoId,
            referencia: orden.numeroOrden,
            mensaje: `La máquina ${maqName} se solapa dentro de ${orden.numeroOrden} el ${candidate.fecha}.`,
          });
        }
        if (candidate.operarioId === peer.operarioId) {
          const opName =
            db.usuarios.find((u) => u.id === candidate.operarioId)?.nombre ?? candidate.operarioId;
          conflictos.push({
            recursoTipo: 'operario',
            recursoId: candidate.operarioId,
            recursoNombre: opName,
            fecha: candidate.fecha,
            turnoId: candidate.turnoId,
            referencia: orden.numeroOrden,
            mensaje: `El operario ${opName} se solapa dentro de ${orden.numeroOrden} el ${candidate.fecha}.`,
          });
        }
      }

      // Contra operaciones de otras órdenes activas
      for (const other of otherOps) {
        const otherRange = toTimeRangeMs(db, other);
        if (!rangesOverlap(candRange, otherRange)) continue;

        const otherOrder = db.ordenes.find((o) => o.id === other.ordenId);
        const visibleRef =
          otherOrder && canAccessEmpresa(actor, otherOrder.empresaId)
            ? otherOrder.numeroOrden
            : null;

        if (candidate.maquinaId === other.maquinaId) {
          const maqName =
            db.maquinas.find((m) => m.id === candidate.maquinaId)?.nombre ?? candidate.maquinaId;
          conflictos.push({
            recursoTipo: 'maquina',
            recursoId: candidate.maquinaId,
            recursoNombre: maqName,
            fecha: candidate.fecha,
            turnoId: other.turnoId,
            referencia: visibleRef,
            mensaje: visibleRef
              ? `La máquina ${maqName} ya está asignada a ${visibleRef} el ${candidate.fecha}.`
              : `La máquina ${maqName} ya tiene ocupación registrada el ${candidate.fecha}.`,
          });
        }

        if (candidate.operarioId === other.operarioId) {
          const opName =
            db.usuarios.find((u) => u.id === candidate.operarioId)?.nombre ?? candidate.operarioId;
          conflictos.push({
            recursoTipo: 'operario',
            recursoId: candidate.operarioId,
            recursoNombre: opName,
            fecha: candidate.fecha,
            turnoId: other.turnoId,
            referencia: visibleRef,
            mensaje: visibleRef
              ? `El operario ${opName} ya tiene turno en ${visibleRef} el ${candidate.fecha}.`
              : `El operario ${opName} ya tiene turno asignado el ${candidate.fecha}.`,
          });
        }
      }
    }

    if (conflictos.length > 0) {
      if (!confirmarConflicto) {
        throw new DomainError({
          status: 409,
          code: 'CONFLICTO_PROGRAMACION',
          detail: conflictos.map((c) => c.mensaje).join(' '),
        });
      }
      if (!hasPermission(actor, 'produccion.programar.conflicto')) {
        throw new DomainError({
          status: 403,
          code: 'ACCESO_DENEGADO',
          detail: 'No tienes permiso para confirmar solapes de programación.',
        });
      }
      if (!motivo) {
        throw new DomainError({
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'Confirmar un conflicto de programación requiere indicar un motivo.',
          errors: [{ campo: 'motivo', mensaje: 'Motivo obligatorio para confirmar solape.' }],
        });
      }
      if (process.env.SYCLOX_ALLOW_SCHEDULE_CONFLICTS !== 'true') {
        throw new DomainError({
          status: 409,
          code: 'CONFLICTO_PROGRAMACION',
          detail: conflictos.map((conflicto) => conflicto.mensaje).join(' '),
        });
      }
    }

    // Construir operaciones nuevas preservando saldo/avances de operaciones existentes
    const existingById = new Map(existingOps.map((op) => [op.id, op]));
    const nextOps: OperacionRecord[] = parsedOps.map((op) => {
      const prev = op.id ? existingById.get(op.id) : undefined;
      return {
        id: op.resolvedId,
        ordenId: orden.id,
        secuencia: op.secuencia,
        procesoId: op.procesoId,
        maquinaId: op.maquinaId,
        operarioId: op.operarioId,
        fecha: op.fecha,
        turnoId: op.turnoId,
        inicio: op.inicio,
        fin: op.fin,
        cantidadObjetivo: orden.cantidad,
        saldo: prev ? prev.saldo : orden.cantidad,
        tieneAvances: prev ? prev.tieneAvances : false,
      };
    });

    db.operaciones = db.operaciones.filter((op) => op.ordenId !== orden.id).concat(nextOps);

    const finalOp = nextOps[nextOps.length - 1] ?? null;
    orden.operacionFinalId = finalOp?.id ?? null;
    orden.prioridad = prioridad;
    orden.fechaPrevista = fechaPrevista;
    if (orden.estado === 'pendiente') {
      orden.estado = 'programada';
    }
    if (finalOp) {
      orden.saldo = finalOp.saldo;
    }
    orden.version += 1;
    orden.actualizadaPor = actor.usuarioId;
    orden.actualizadaEn = new Date().toISOString();

    db.historialProgramacion.push({
      id: `hprog-${randomUUID()}`,
      ordenId: orden.id,
      versionOrden: orden.version,
      responsableId: actor.usuarioId,
      fechaPrevista,
      prioridad,
      conflictoConfirmado: conflictos.length > 0 && confirmarConflicto,
      motivoConflicto: conflictos.length > 0 && confirmarConflicto ? motivo : null,
      registradoEn: orden.actualizadaEn,
    });

    return {
      programacion: buildProgramacionResponse(db, orden.id),
      conflictos,
    };
  });
}
