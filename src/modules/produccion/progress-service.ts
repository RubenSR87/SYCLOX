import { randomUUID } from 'node:crypto';
import type { Actor } from '@/server/auth/actor';
import {
  assertEmpresaScope,
  canAccessEmpresa,
  hasPermission,
  requireAnyPermission,
  requirePermission,
} from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type {
  AjusteAvanceRecord,
  AvanceRecord,
  OperacionRecord,
  OrdenRecord,
  SycloxDatabase,
} from '@/server/db/types';
import { hashPayload, runIdempotentTransaction } from '@/server/http/idempotency';
import { DomainError, type FieldError } from '@/server/http/problem';
import { paginateSlice, type PaginationMeta, type PaginationParams } from '@/server/http/response';
import { requireScopedOrder, toOrdenListadoItem, type OrdenListadoItem } from './orders-service';
import { canReadAssignedPlan } from '@/server/files/file-service';

function requireAssignedOperation(db: SycloxDatabase, actor: Actor, id: string) {
  const operation = db.operaciones.find((row) => row.id === id);
  if (!operation) {
    throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'La operación indicada no existe.' });
  }
  const order = requireScopedOrder(db, actor, operation.ordenId);
  if (operation.operarioId !== actor.usuarioId) {
    throw new DomainError({ status: 403, code: 'ACCESO_DENEGADO', detail: 'Esta operación está asignada a otro operario.' });
  }
  return { operation, order };
}

export interface PredecesoraInfo {
  secuencia: number;
  procesoNombre: string;
  operarioNombre: string;
  completadas: number;
  cantidadObjetivo: number;
  saldo: number;
}

function buildPredecessorInfo(
  db: SycloxDatabase,
  op: OperacionRecord,
): { disponibleParaRegistrar: number; predecesora: PredecesoraInfo | null } {
  const predecessor = db.operaciones
    .filter((row) => row.ordenId === op.ordenId && row.secuencia < op.secuencia)
    .sort((a, b) => b.secuencia - a.secuencia)[0];

  if (!predecessor) {
    return { disponibleParaRegistrar: op.saldo, predecesora: null };
  }

  const predCompletadas = Math.max(0, predecessor.cantidadObjetivo - predecessor.saldo);
  const opCompletadas = Math.max(0, op.cantidadObjetivo - op.saldo);
  const disponibleParaRegistrar = Math.min(op.saldo, Math.max(0, predCompletadas - opCompletadas));

  return {
    disponibleParaRegistrar,
    predecesora: {
      secuencia: predecessor.secuencia,
      procesoNombre: db.procesos.find((p) => p.id === predecessor.procesoId)?.nombre ?? predecessor.procesoId,
      operarioNombre: db.usuarios.find((u) => u.id === predecessor.operarioId)?.nombre ?? predecessor.operarioId,
      completadas: predCompletadas,
      cantidadObjetivo: predecessor.cantidadObjetivo,
      saldo: predecessor.saldo,
    },
  };
}

export interface AsignacionPlantaItem {
  operacionId: string;
  ordenId: string;
  numeroOrden: string;
  estadoOrden: string;
  prioridad: string;
  numeroParte: string;
  componenteNombre: string;
  secuencia: number;
  operacionNombre: string;
  maquinaId: string;
  maquinaNombre: string;
  fecha: string;
  turnoId: string | null;
  turnoNombre: string | null;
  cantidadObjetivo: number;
  completadas: number;
  saldo: number;
  disponibleParaRegistrar: number;
  predecesora: PredecesoraInfo | null;
  toleranciaReferencia: string;
  planoArchivoId?: string;
  preparacionId?: string;
}

export interface AvanceVista extends AvanceRecord {
  maquinaNombre: string;
  operarioNombre: string;
  ajustes: AjusteAvanceRecord[];
}

function recalculateOperacionAndOrder(db: SycloxDatabase, orden: OrdenRecord, operacionId: string) {
  const op = db.operaciones.find((item) => item.id === operacionId && item.ordenId === orden.id);
  if (!op) return;

  const opAvances = db.avances.filter((a) => a.operacionId === op.id);
  const sumEfectiva = opAvances.reduce((acc, a) => acc + a.cantidadEfectiva, 0);
  op.tieneAvances = opAvances.length > 0;
  op.saldo = Math.max(0, op.cantidadObjetivo - sumEfectiva);

  const opsOrden = db.operaciones
    .filter((item) => item.ordenId === orden.id)
    .sort((a, b) => a.secuencia - b.secuencia);

  const finalOp =
    (orden.operacionFinalId
      ? opsOrden.find((item) => item.id === orden.operacionFinalId)
      : undefined) ?? opsOrden[opsOrden.length - 1];

  const anyProgress = opsOrden.some((item) => item.tieneAvances);
  if (finalOp) {
    orden.saldo = finalOp.saldo;
  }

  if (orden.estado !== 'entregada') {
    const lastClockEvent = finalOp && (db.eventosOperacion ?? []).findLast((event) => event.operacionId === finalOp.id);
    if (finalOp && finalOp.saldo === 0 && anyProgress && (!lastClockEvent || lastClockEvent.tipo === 'finalizacion')) {
      orden.estado = 'pendiente_calidad';
    } else if (anyProgress) {
      orden.estado = 'en_produccion';
    } else if (opsOrden.length > 0) {
      orden.estado = 'programada';
    } else {
      orden.estado = 'pendiente';
    }
  }
}

export async function listarAsignacionesPlanta(
  actor: Actor,
  filters: { fecha?: string; turnoId?: string },
  pagination: PaginationParams,
): Promise<{ items: AsignacionPlantaItem[]; meta: PaginationMeta }> {
  requirePermission(actor, 'produccion.asignaciones.leer');
  const db = await readState();

  const fecha = filters.fecha?.trim() || '';
  const turnoId = filters.turnoId?.trim() || '';

  const items: AsignacionPlantaItem[] = db.operaciones
    .filter((op) => {
      if (!hasPermission(actor, 'produccion.supervision.leer') && op.operarioId !== actor.usuarioId) return false;
      const orden = db.ordenes.find((o) => o.id === op.ordenId);
      if (!orden || orden.estado === 'entregada' || !canAccessEmpresa(actor, orden.empresaId)) {
        return false;
      }
      if (fecha && op.fecha !== fecha) return false;
      if (turnoId && op.turnoId !== turnoId) return false;
      return true;
    })
    .map((op) => {
      const orden = db.ordenes.find((o) => o.id === op.ordenId)!;
      const comp = db.componentes.find((c) => c.id === orden.componenteId);
      const proc = db.procesos.find((p) => p.id === op.procesoId);
      const maq = db.maquinas.find((m) => m.id === op.maquinaId);
      const turno = op.turnoId ? db.turnos.find((t) => t.id === op.turnoId) : null;
      const tolDim = comp?.dimensiones.find((d) =>
        d.nombre.toLowerCase().includes('tolerancia'),
      );
      const archivoId = comp?.planoVigente?.archivoId;
      const preparacionId = op.operarioId === actor.usuarioId && hasPermission(actor, 'catalogo.planos.asignados.leer')
        ? db.instruccionesOperacion?.find((link) => link.operacionId === op.id)?.preparacionId : undefined;

      const predInfo = buildPredecessorInfo(db, op);
      return {
        operacionId: op.id,
        ordenId: orden.id,
        numeroOrden: orden.numeroOrden,
        estadoOrden: orden.estado,
        prioridad: orden.prioridad,
        numeroParte: comp?.numeroParte ?? orden.componenteId,
        componenteNombre: comp?.nombre ?? orden.componenteId,
        secuencia: op.secuencia,
        operacionNombre: proc?.nombre ?? op.procesoId,
        maquinaId: op.maquinaId,
        maquinaNombre: maq?.nombre ?? op.maquinaId,
        fecha: op.fecha,
        turnoId: op.turnoId,
        turnoNombre: turno?.nombre ?? op.turnoId,
        cantidadObjetivo: op.cantidadObjetivo,
        completadas: Math.max(0, op.cantidadObjetivo - op.saldo),
        saldo: op.saldo,
        disponibleParaRegistrar: predInfo.disponibleParaRegistrar,
        predecesora: predInfo.predecesora,
        toleranciaReferencia: tolDim ? `${tolDim.valor} ${tolDim.unidad}` : 'Según plano vigente',
        preparacionId,
        planoArchivoId: !preparacionId && archivoId && canReadAssignedPlan(db, actor, archivoId, op.id) ? archivoId : undefined,
      };
    })
    .sort((a, b) => {
      const activeDiff = (b.saldo > 0 ? 1 : 0) - (a.saldo > 0 ? 1 : 0);
      if (activeDiff !== 0) return activeDiff;
      const readyDiff = (b.disponibleParaRegistrar > 0 ? 1 : 0) - (a.disponibleParaRegistrar > 0 ? 1 : 0);
      if (readyDiff !== 0) return readyDiff;
      const priorityDiff = (a.prioridad === 'alta' ? 0 : 1) - (b.prioridad === 'alta' ? 0 : 1);
      if (priorityDiff !== 0) return priorityDiff;
      return a.fecha.localeCompare(b.fecha) || a.secuencia - b.secuencia;
    });

  return paginateSlice(items, pagination);
}

export async function listarAvancesOperacion(
  actor: Actor,
  operacionId: string,
  pagination: PaginationParams,
): Promise<{
  operacion: { id: string; ordenId: string; numeroOrden: string; saldo: number; cantidadObjetivo: number };
  items: AvanceVista[];
  meta: PaginationMeta & { cantidadObjetivo: number; saldo: number };
}> {
  requirePermission(actor, 'produccion.avances.leer');
  const db = await readState();

  const op = db.operaciones.find((item) => item.id === operacionId);
  if (!op) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La operación solicitada no existe.',
    });
  }
  const orden = db.ordenes.find((o) => o.id === op.ordenId);
  if (!orden) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La orden asociada no existe.',
    });
  }
  assertEmpresaScope(actor, orden.empresaId);

  const canSupervise =
    hasPermission(actor, 'produccion.supervision.leer') ||
    hasPermission(actor, 'produccion.avances.ajustar') ||
    hasPermission(actor, 'produccion.programar');
  if (op.operarioId !== actor.usuarioId && !canSupervise) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'Solo puedes consultar avances de operaciones asignadas o bajo supervisión.',
    });
  }

  const list = db.avances
    .filter((a) => a.operacionId === op.id)
    .sort((a, b) => a.fechaEjecucion.localeCompare(b.fechaEjecucion) || a.id.localeCompare(b.id))
    .map<AvanceVista>((a) => ({
      ...a,
      maquinaNombre: db.maquinas.find((m) => m.id === a.maquinaId)?.nombre ?? a.maquinaId,
      operarioNombre: db.usuarios.find((u) => u.id === a.operarioId)?.nombre ?? a.operarioId,
      ajustes: db.ajustesAvance.filter((aj) => aj.avanceId === a.id),
    }));

  const paged = paginateSlice(list, pagination);
  return {
    operacion: {
      id: op.id,
      ordenId: orden.id,
      numeroOrden: orden.numeroOrden,
      saldo: op.saldo,
      cantidadObjetivo: op.cantidadObjetivo,
    },
    items: paged.items,
    meta: {
      ...paged.meta,
      cantidadObjetivo: op.cantidadObjetivo,
      saldo: op.saldo,
    },
  };
}

export async function registrarAvance(
  actor: Actor,
  operacionId: string,
  body: {
    maquinaId: unknown;
    cantidad: unknown;
    duracionMin: unknown;
    fechaEjecucion: unknown;
    nota?: unknown;
  },
  idempotencyKey: string,
): Promise<{
  status: number;
  data: { avance: AvanceRecord; saldoOperacion: number; orden: OrdenListadoItem };
}> {
  requirePermission(actor, 'produccion.avances.crear');

  const errors: FieldError[] = [];
  const maquinaId = typeof body.maquinaId === 'string' ? body.maquinaId.trim() : '';
  if (!maquinaId) errors.push({ campo: 'maquinaId', mensaje: 'Máquina requerida.' });

  const cantidad = typeof body.cantidad === 'number' ? body.cantidad : Number(body.cantidad);
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    errors.push({ campo: 'cantidad', mensaje: 'Debe ser un entero positivo.' });
  }

  const duracionMin =
    typeof body.duracionMin === 'number' ? body.duracionMin : Number(body.duracionMin);
  if (!Number.isInteger(duracionMin) || duracionMin <= 0) {
    errors.push({ campo: 'duracionMin', mensaje: 'Debe ser un entero positivo en minutos.' });
  }

  const fechaEjecucion =
    typeof body.fechaEjecucion === 'string' ? body.fechaEjecucion.trim() : '';
  if (!fechaEjecucion || Number.isNaN(new Date(fechaEjecucion).getTime())) {
    errors.push({ campo: 'fechaEjecucion', mensaje: 'Instante ISO 8601 inválido.' });
  }

  if (errors.length > 0) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Los datos del avance son inválidos.',
      errors,
    });
  }

  const nota = typeof body.nota === 'string' ? body.nota.trim() || null : null;

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: `/api/v1/operaciones/${operacionId}/avances`,
    idempotencyKey,
    payloadHash: hashPayload({ maquinaId, cantidad, duracionMin, fechaEjecucion, nota }),
    authorize: (db) => { requireAssignedOperation(db, actor, operacionId); },
    execute: (db) => {
      const { operation: op, order: orden } = requireAssignedOperation(db, actor, operacionId);

      if (maquinaId !== op.maquinaId || !db.maquinas.some((m) => m.id === maquinaId)) {
        throw new DomainError({
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'La máquina indicada no corresponde a la operación asignada.',
          errors: [{ campo: 'maquinaId', mensaje: 'Usa la máquina programada.' }],
        });
      }

      const lastEvent = (db.eventosOperacion ?? []).findLast((event) => event.operacionId === op.id);
      if (orden.estado === 'entregada' || orden.estado === 'pendiente' ||
          lastEvent?.tipo === 'pausa' || lastEvent?.tipo === 'finalizacion') {
        throw new DomainError({
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: 'El estado actual de la orden no permite registrar avances.',
        });
      }

      if (cantidad > op.saldo) {
        throw new DomainError({
          status: 409,
          code: 'SALDO_INSUFICIENTE',
          detail: `La cantidad (${cantidad}) supera el saldo pendiente de esta operación (${op.saldo} uds.).`,
        });
      }

      const predecessor = db.operaciones.filter((row) => row.ordenId === orden.id && row.secuencia < op.secuencia)
        .sort((a, b) => b.secuencia - a.secuencia)[0];
      if (predecessor) {
        const predCompletadas = Math.max(0, predecessor.cantidadObjetivo - predecessor.saldo);
        const opCompletadas = Math.max(0, op.cantidadObjetivo - op.saldo);
        if (opCompletadas + cantidad > predCompletadas) {
          const disponibleDesdePredecesora = Math.max(0, predCompletadas - opCompletadas);
          const predProc = db.procesos.find((p) => p.id === predecessor.procesoId)?.nombre ?? predecessor.procesoId;
          const predOperario = db.usuarios.find((u) => u.id === predecessor.operarioId)?.nombre ?? predecessor.operarioId;
          throw new DomainError({
            status: 409,
            code: 'SALDO_INSUFICIENTE',
            detail: `No puedes registrar ${cantidad} ud(s) todavía: la operación anterior (Sec. ${predecessor.secuencia} · ${predProc}, asignada a ${predOperario}) tiene ${predCompletadas} de ${predecessor.cantidadObjetivo} ud(s) procesadas. Piezas disponibles para esta estación: ${disponibleDesdePredecesora}.`,
          });
        }
      }

      const now = new Date().toISOString();
      const avance: AvanceRecord = {
        id: `av-${randomUUID()}`,
        ordenId: orden.id,
        operacionId: op.id,
        maquinaId,
        operarioId: actor.usuarioId,
        cantidad,
        duracionMin,
        fechaEjecucion: new Date(fechaEjecucion).toISOString(),
        cantidadEfectiva: cantidad,
        duracionMinEfectiva: duracionMin,
        nota,
        version: 1,
        creadoEn: now,
      };

      db.avances.push(avance);
      recalculateOperacionAndOrder(db, orden, op.id);
      orden.version += 1;
      orden.actualizadaPor = actor.usuarioId;
      orden.actualizadaEn = now;

      return {
        status: 201,
        data: {
          avance,
          saldoOperacion: op.saldo,
          orden: toOrdenListadoItem(db, orden),
        },
      };
    },
  });
}

export async function ajustarAvance(
  actor: Actor,
  avanceId: string,
  body: {
    cantidad?: unknown;
    duracionMin?: unknown;
    motivo: unknown;
    versionEsperada: unknown;
  },
  idempotencyKey: string,
) {
  requirePermission(actor, 'produccion.avances.ajustar');

  const errors: FieldError[] = [];
  const motivo = typeof body.motivo === 'string' ? body.motivo.trim() : '';
  if (!motivo) {
    errors.push({ campo: 'motivo', mensaje: 'El motivo del ajuste es obligatorio.' });
  }

  const versionEsperada =
    typeof body.versionEsperada === 'number' ? body.versionEsperada : Number(body.versionEsperada);
  if (!Number.isInteger(versionEsperada) || versionEsperada < 1) {
    errors.push({ campo: 'versionEsperada', mensaje: 'Versión esperada inválida.' });
  }

  const hasCantidad = body.cantidad !== undefined && body.cantidad !== null && body.cantidad !== '';
  const hasDuracion =
    body.duracionMin !== undefined && body.duracionMin !== null && body.duracionMin !== '';

  if (!hasCantidad && !hasDuracion) {
    errors.push({
      campo: 'cantidad',
      mensaje: 'Debes indicar al menos un cambio en cantidad o duración.',
    });
  }

  const nextCantidad = hasCantidad ? Number(body.cantidad) : undefined;
  if (nextCantidad !== undefined && (!Number.isInteger(nextCantidad) || nextCantidad < 0)) {
    errors.push({ campo: 'cantidad', mensaje: 'La cantidad corregida debe ser entera >= 0.' });
  }

  const nextDuracion = hasDuracion ? Number(body.duracionMin) : undefined;
  if (nextDuracion !== undefined && (!Number.isInteger(nextDuracion) || nextDuracion <= 0)) {
    errors.push({
      campo: 'duracionMin',
      mensaje: 'La duración corregida debe ser un entero positivo.',
    });
  }

  if (errors.length > 0) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Los datos del ajuste de avance son inválidos.',
      errors,
    });
  }

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: `/api/v1/avances/${avanceId}/ajustes`,
    idempotencyKey,
    payloadHash: hashPayload({
      cantidad: nextCantidad ?? null,
      duracionMin: nextDuracion ?? null,
      motivo,
      versionEsperada,
    }),
    authorize: (db) => {
      const advance = db.avances.find((item) => item.id === avanceId);
      if (!advance) {
        throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'El avance solicitado no existe.' });
      }
      requireScopedOrder(db, actor, advance.ordenId);
    },
    execute: (db) => {
      const avance = db.avances.find((a) => a.id === avanceId);
      if (!avance) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'El avance solicitado no existe.',
        });
      }

      const orden = db.ordenes.find((o) => o.id === avance.ordenId);
      const op = db.operaciones.find((o) => o.id === avance.operacionId);
      if (!orden || !op) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'La orden u operación asociada no existe.',
        });
      }
      assertEmpresaScope(actor, orden.empresaId);

      if (orden.estado === 'entregada' || (db.eventosOperacion ?? []).some((event) =>
        event.operacionId === op.id && event.tipo === 'finalizacion',
      )) {
        throw new DomainError({
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: 'No se pueden ajustar avances de una operación finalizada o una orden entregada.',
        });
      }

      if (avance.version !== versionEsperada) {
        throw new DomainError({
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'El avance fue ajustado previamente. Recarga antes de corregir.',
        });
      }

      const appliedCantidad = nextCantidad ?? avance.cantidadEfectiva;
      const appliedDuracion = nextDuracion ?? avance.duracionMinEfectiva;

      // Validar que la suma efectiva no exceda el objetivo de la operación
      const otherSum = db.avances
        .filter((a) => a.operacionId === op.id && a.id !== avance.id)
        .reduce((acc, a) => acc + a.cantidadEfectiva, 0);

      const peers = db.operaciones.filter((row) => row.ordenId === orden.id);
      const previous = peers.filter((row) => row.secuencia < op.secuencia).sort((a, b) => b.secuencia - a.secuencia)[0];
      const next = peers.filter((row) => row.secuencia > op.secuencia).sort((a, b) => a.secuencia - b.secuencia)[0];
      const adjustedTotal = otherSum + appliedCantidad;
      if (adjustedTotal > op.cantidadObjetivo ||
          (previous && adjustedTotal > previous.cantidadObjetivo - previous.saldo) ||
          (next && adjustedTotal < next.cantidadObjetivo - next.saldo)) {
        throw new DomainError({
          status: 409,
          code: 'SALDO_INSUFICIENTE',
          detail: 'La cantidad ajustada supera el objetivo de la operación.',
        });
      }

      const now = new Date().toISOString();
      const ajuste: AjusteAvanceRecord = {
        id: `aj-${randomUUID()}`,
        avanceId: avance.id,
        cantidadAnterior: avance.cantidadEfectiva,
        cantidadAplicada: appliedCantidad,
        duracionMinAnterior: avance.duracionMinEfectiva,
        duracionMinAplicada: appliedDuracion,
        motivo,
        autorId: actor.usuarioId,
        creadoEn: now,
      };

      // Conservar avance.cantidad y avance.duracionMin originales intactos
      avance.cantidadEfectiva = appliedCantidad;
      avance.duracionMinEfectiva = appliedDuracion;
      avance.version += 1;

      db.ajustesAvance.push(ajuste);
      recalculateOperacionAndOrder(db, orden, op.id);
      orden.version += 1;
      orden.actualizadaPor = actor.usuarioId;
      orden.actualizadaEn = now;

      return {
        status: 201,
        data: {
          ajuste,
          avance,
          saldoOperacion: op.saldo,
          orden: toOrdenListadoItem(db, orden),
        },
      };
    },
  });
}

export async function obtenerResumenAvancesOrden(actor: Actor, ordenIdOrNumero: string) {
  requirePermission(actor, 'produccion.avances.leer');
  requireAnyPermission(actor, ['ordenes.leer', 'ordenes.asignadas.leer']);
  const db = await readState();
  const orden =
    db.ordenes.find((o) => o.id === ordenIdOrNumero) ??
    db.ordenes.find((o) => o.numeroOrden.toUpperCase() === ordenIdOrNumero.trim().toUpperCase());
  if (!orden) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La orden solicitada no existe.',
    });
  }
  assertEmpresaScope(actor, orden.empresaId);
  const supervises = hasPermission(actor, 'produccion.supervision.leer') || hasPermission(actor, 'produccion.programar') || hasPermission(actor, 'produccion.avances.ajustar');

  const operaciones = db.operaciones
    .filter((op) => op.ordenId === orden.id && (supervises || op.operarioId === actor.usuarioId))
    .sort((a, b) => a.secuencia - b.secuencia)
    .map((op) => {
      const predInfo = buildPredecessorInfo(db, op);
      return {
        ...op,
        procesoNombre: db.procesos.find((p) => p.id === op.procesoId)?.nombre ?? op.procesoId,
        maquinaNombre: db.maquinas.find((m) => m.id === op.maquinaId)?.nombre ?? op.maquinaId,
        operarioNombre: db.usuarios.find((u) => u.id === op.operarioId)?.nombre ?? op.operarioId,
        disponibleParaRegistrar: predInfo.disponibleParaRegistrar,
        predecesora: predInfo.predecesora,
      };
    });

  if (!supervises && operaciones.length === 0) {
    throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'La orden no tiene asignaciones visibles.' });
  }
  const operationIds = new Set(operaciones.map((op) => op.id));
  const avances = db.avances
    .filter((a) => a.ordenId === orden.id && operationIds.has(a.operacionId))
    .sort((a, b) => b.fechaEjecucion.localeCompare(a.fechaEjecucion))
    .map<AvanceVista>((a) => ({
      ...a,
      maquinaNombre: db.maquinas.find((m) => m.id === a.maquinaId)?.nombre ?? a.maquinaId,
      operarioNombre: db.usuarios.find((u) => u.id === a.operarioId)?.nombre ?? a.operarioId,
      ajustes: db.ajustesAvance.filter((aj) => aj.avanceId === a.id),
    }));

  const comp = db.componentes.find((c) => c.id === orden.componenteId);
  const reportesMaterial = [...(db.reportesMaterialPlanta ?? [])]
    .filter((r) => r.ordenId === orden.id && operationIds.has(r.operacionId))
    .sort((a, b) => b.reportadoEn.localeCompare(a.reportadoEn));

  return {
    orden: toOrdenListadoItem(db, orden),
    operaciones,
    avances,
    maquinas: db.maquinas.filter((m) => supervises || operaciones.some((op) => op.maquinaId === m.id))
      .map((m) => ({ id: m.id, nombre: m.nombre })),
    materialBaseId: comp?.materialId ?? null,
    materiales: db.materiales.map((m) => ({ id: m.id, nombre: m.nombre })),
    reportesMaterial,
  };
}
