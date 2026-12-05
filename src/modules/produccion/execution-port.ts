import type { AjusteAvanceRecord, AvanceRecord } from '@/server/db/types';
import type { OrdenListadoItem } from './orders-service';
import type { AsignacionPlantaItem } from './progress-service';

export type TipoEventoOperacion = 'inicio' | 'pausa' | 'reanudacion' | 'finalizacion';
export type EstadoOperacion = 'pendiente' | 'en_curso' | 'pausada' | 'finalizada';

export interface EventoOperacion {
  id: string;
  operacionId: string;
  tipo: TipoEventoOperacion;
  secuencia: number;
  ocurridoEn: string;
  actorId: string;
}

export type ExecutionPortResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; detail: string };

export interface ExecutionPort {
  listarAsignaciones(filters?: {
    fecha?: string;
    turnoId?: string;
  }): Promise<ExecutionPortResult<AsignacionPlantaItem[]>>;
  listarEventos(operacionId: string): Promise<
    ExecutionPortResult<{
      estado: EstadoOperacion;
      tiempoEfectivoMin: number;
      version: number;
      eventos: EventoOperacion[];
    }>
  >;
  registrarEvento(
    operacionId: string,
    input: { tipo: TipoEventoOperacion; versionEsperada: number },
    idempotencyKey: string,
  ): Promise<
    ExecutionPortResult<{
      evento: EventoOperacion;
      estado: EstadoOperacion;
      tiempoEfectivoMin: number;
      version: number;
    }>
  >;
  registrarAvance(
    operacionId: string,
    input: {
      maquinaId: string;
      cantidad: number;
      fechaEjecucion: string;
      duracionMin?: number;
      nota?: string | null;
    },
    idempotencyKey: string,
  ): Promise<
    ExecutionPortResult<{
      avance: AvanceRecord;
      saldoOperacion: number;
      orden?: OrdenListadoItem;
    }>
  >;
  ajustarAvance(
    avanceId: string,
    input: { cantidad?: number; duracionMin?: number; motivo: string; versionEsperada: number },
    idempotencyKey: string,
  ): Promise<
    ExecutionPortResult<{
      ajuste: AjusteAvanceRecord;
      avance: AvanceRecord;
      saldoOperacion: number;
    }>
  >;
}

function computeEffectiveMs(
  eventos: readonly EventoOperacion[],
  nowMs?: number,
): number {
  let totalMs = 0;
  let activeStartMs: number | null = null;
  for (const ev of [...eventos].sort((a, b) => a.secuencia - b.secuencia)) {
    const ts = new Date(ev.ocurridoEn).getTime();
    if (ev.tipo === 'inicio' || ev.tipo === 'reanudacion') {
      activeStartMs = ts;
    } else if ((ev.tipo === 'pausa' || ev.tipo === 'finalizacion') && activeStartMs !== null) {
      totalMs += Math.max(0, ts - activeStartMs);
      activeStartMs = null;
    }
  }
  if (activeStartMs !== null && nowMs !== undefined) {
    totalMs += Math.max(0, nowMs - activeStartMs);
  }
  return totalMs;
}

export function computeEffectiveSeconds(
  eventos: readonly EventoOperacion[],
  nowMs?: number,
): number {
  return Math.max(0, Math.floor(computeEffectiveMs(eventos, nowMs) / 1000));
}

export function computeEffectiveMinutes(
  eventos: readonly EventoOperacion[],
  nowMs?: number,
): number {
  return Math.round(computeEffectiveMs(eventos, nowMs) / 60_000);
}

export function createSyntheticExecutionPort(options?: {
  actorId?: string;
  initialCompleted?: number;
  initialObjective?: number;
  baseTimeMs?: number;
}): ExecutionPort {
  const actorId = options?.actorId ?? 'usr-operario-1';
  const objetivo = options?.initialObjective ?? 50;
  let completadas = options?.initialCompleted ?? 31;
  let estado: EstadoOperacion = 'pendiente';
  let opVersion = 1;
  let currentClockMs = options?.baseTimeMs ?? Date.parse('2026-12-04T10:00:00.000Z');
  const eventos: EventoOperacion[] = [];
  const avances: AvanceRecord[] = [
    {
      id: 'av-sint-1',
      ordenId: 'ord-1054',
      operacionId: 'op-1054-2',
      maquinaId: 'maq-cnc-02',
      operarioId: 'usr-operario-1',
      cantidad: completadas,
      duracionMin: 120,
      fechaEjecucion: '2026-12-04T09:00:00.000Z',
      cantidadEfectiva: completadas,
      duracionMinEfectiva: 120,
      nota: 'Avance inicial',
      version: 1,
      creadoEn: '2026-12-04T09:00:00.000Z',
    },
  ];
  const ajustes: AjusteAvanceRecord[] = [];
  const idemMap = new Map<string, { payload: string; status: number; data: unknown }>();

  const assignedOpId = 'op-1054-2';
  const assignedOperarioId = 'usr-operario-1';

  return {
    async listarAsignaciones() {
      if (actorId !== assignedOperarioId) {
        return { ok: true, status: 200, data: [] };
      }
      return {
        ok: true,
        status: 200,
        data: [
          {
            operacionId: assignedOpId,
            ordenId: 'ord-1054',
            numeroOrden: 'OP-1054',
            estadoOrden: 'en_produccion',
            prioridad: 'alta',
            numeroParte: 'NP-2048',
            componenteNombre: 'Buje cónico autolubricado de precisión',
            secuencia: 2,
            operacionNombre: 'Mecanizado CNC',
            maquinaId: 'maq-cnc-02',
            maquinaNombre: 'Torno CNC-02',
            fecha: '2026-12-02',
            turnoId: 'turno-manana',
            turnoNombre: 'Mañana',
            cantidadObjetivo: objetivo,
            completadas,
            saldo: Math.max(0, objetivo - completadas),
            disponibleParaRegistrar: Math.max(0, objetivo - completadas),
            predecesora: null,
            toleranciaReferencia: '±0.012 mm',
          },
        ],
      };
    },

    async listarEventos(operacionId) {
      if (operacionId !== assignedOpId) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'Operación no encontrada.',
        };
      }
      return {
        ok: true,
        status: 200,
        data: {
          estado,
          tiempoEfectivoMin: computeEffectiveMinutes(eventos),
          version: opVersion,
          eventos: [...eventos],
        },
      };
    },

    async registrarEvento(operacionId, input, idempotencyKey) {
      if (actorId !== assignedOperarioId) {
        return {
          ok: false,
          status: 403,
          code: 'ACCESO_DENEGADO',
          detail: 'La operación pertenece a otro operario.',
        };
      }
      if (operacionId !== assignedOpId) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'Operación no encontrada.',
        };
      }

      const payloadHash = JSON.stringify({ op: operacionId, input });
      const cached = idemMap.get(`ev:${idempotencyKey}`);
      if (cached) {
        if (cached.payload !== payloadHash) {
          return {
            ok: false,
            status: 409,
            code: 'CLAVE_REUTILIZADA',
            detail: 'Clave reutilizada con evento distinto.',
          };
        }
        return {
          ok: true,
          status: cached.status,
          data: cached.data as {
            evento: EventoOperacion;
            estado: EstadoOperacion;
            tiempoEfectivoMin: number;
            version: number;
          },
        };
      }

      if (input.versionEsperada !== opVersion) {
        return {
          ok: false,
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'La operación cambió de estado. Recarga antes de continuar.',
        };
      }

      const validTransition =
        (estado === 'pendiente' && input.tipo === 'inicio') ||
        (estado === 'en_curso' && input.tipo === 'pausa') ||
        (estado === 'pausada' && input.tipo === 'reanudacion') ||
        (estado === 'en_curso' && input.tipo === 'finalizacion');

      if (!validTransition) {
        return {
          ok: false,
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: `No se puede registrar "${input.tipo}" cuando la operación está "${estado}".`,
        };
      }

      if (input.tipo === 'finalizacion' && completadas < objetivo) {
        return {
          ok: false,
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: `No se puede finalizar mientras exista saldo pendiente (${objetivo - completadas} uds.).`,
        };
      }

      currentClockMs += 15 * 60_000;
      const ev: EventoOperacion = {
        id: `ev-sint-${eventos.length + 1}`,
        operacionId,
        tipo: input.tipo,
        secuencia: eventos.length + 1,
        ocurridoEn: new Date(currentClockMs).toISOString(),
        actorId,
      };
      eventos.push(ev);

      if (input.tipo === 'inicio' || input.tipo === 'reanudacion') estado = 'en_curso';
      if (input.tipo === 'pausa') estado = 'pausada';
      if (input.tipo === 'finalizacion') estado = 'finalizada';
      opVersion += 1;

      const data = {
        evento: ev,
        estado,
        tiempoEfectivoMin: computeEffectiveMinutes(eventos),
        version: opVersion,
      };
      idemMap.set(`ev:${idempotencyKey}`, { payload: payloadHash, status: 201, data });
      return { ok: true, status: 201, data };
    },

    async registrarAvance(operacionId, input, idempotencyKey) {
      if (actorId !== assignedOperarioId) {
        return {
          ok: false,
          status: 403,
          code: 'ACCESO_DENEGADO',
          detail: 'Esta operación está asignada a otro operario.',
        };
      }
      if (operacionId !== assignedOpId) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'Operación no encontrada.',
        };
      }

      const payloadHash = JSON.stringify({ op: operacionId, input });
      const cached = idemMap.get(`av:${idempotencyKey}`);
      if (cached) {
        if (cached.payload !== payloadHash) {
          return {
            ok: false,
            status: 409,
            code: 'CLAVE_REUTILIZADA',
            detail: 'Clave reutilizada con datos distintos.',
          };
        }
        return {
          ok: true,
          status: 201,
          data: cached.data as { avance: AvanceRecord; saldoOperacion: number },
        };
      }

      if (estado !== 'en_curso') {
        return {
          ok: false,
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: 'La operación debe estar en curso para registrar avances.',
        };
      }

      const saldoActual = Math.max(0, objetivo - completadas);
      if (input.cantidad <= 0 || !Number.isInteger(input.cantidad)) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'La cantidad debe ser entera positiva.',
        };
      }
      if (input.cantidad > saldoActual) {
        return {
          ok: false,
          status: 409,
          code: 'SALDO_INSUFICIENTE',
          detail: 'La cantidad supera el saldo pendiente.',
        };
      }

      completadas += input.cantidad;
      const av: AvanceRecord = {
        id: `av-sint-${avances.length + 1}`,
        ordenId: 'ord-1054',
        operacionId,
        maquinaId: input.maquinaId,
        operarioId: actorId,
        cantidad: input.cantidad,
        duracionMin: input.duracionMin ?? 1,
        fechaEjecucion: input.fechaEjecucion,
        cantidadEfectiva: input.cantidad,
        duracionMinEfectiva: input.duracionMin ?? 1,
        nota: input.nota ?? null,
        version: 1,
        creadoEn: new Date().toISOString(),
      };
      avances.push(av);

      const data = { avance: av, saldoOperacion: Math.max(0, objetivo - completadas) };
      idemMap.set(`av:${idempotencyKey}`, { payload: payloadHash, status: 201, data });
      return { ok: true, status: 201, data };
    },

    async ajustarAvance(avanceId, input, idempotencyKey) {
      const av = avances.find((a) => a.id === avanceId);
      if (!av) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'Avance no encontrado.',
        };
      }
      if (!input.motivo.trim()) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'El motivo es obligatorio para ajustar.',
        };
      }
      if (av.version !== input.versionEsperada) {
        return {
          ok: false,
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'Versión de avance desactualizada.',
        };
      }

      const nextCantidad = input.cantidad ?? av.cantidadEfectiva;
      const diff = nextCantidad - av.cantidadEfectiva;
      if (completadas + diff > objetivo || nextCantidad < 0) {
        return {
          ok: false,
          status: 409,
          code: 'SALDO_INSUFICIENTE',
          detail: 'El ajuste supera el objetivo o es negativo.',
        };
      }

      const ajuste: AjusteAvanceRecord = {
        id: `aj-sint-${ajustes.length + 1}`,
        avanceId: av.id,
        cantidadAnterior: av.cantidadEfectiva,
        cantidadAplicada: nextCantidad,
        duracionMinAnterior: av.duracionMinEfectiva,
        duracionMinAplicada: input.duracionMin ?? av.duracionMinEfectiva,
        motivo: input.motivo.trim(),
        autorId: actorId,
        creadoEn: new Date().toISOString(),
      };
      // Conservar av.cantidad original intacta
      av.cantidadEfectiva = nextCantidad;
      if (input.duracionMin !== undefined) av.duracionMinEfectiva = input.duracionMin;
      av.version += 1;
      completadas += diff;
      ajustes.push(ajuste);

      void idempotencyKey;
      return {
        ok: true,
        status: 201,
        data: {
          ajuste,
          avance: { ...av },
          saldoOperacion: Math.max(0, objetivo - completadas),
        },
      };
    },
  };
}

export function createHttpExecutionPort(syntheticEventsFallback?: ExecutionPort): ExecutionPort {
  return {
    async listarAsignaciones(filters) {
      const params = new URLSearchParams();
      if (filters?.fecha) params.set('fecha', filters.fecha);
      if (filters?.turnoId) params.set('turnoId', filters.turnoId);
      const res = await fetch(`/api/v1/planta/asignaciones?${params.toString()}`, {
        cache: 'no-store',
      });
      const body = (await res.json().catch(() => null)) as {
        data?: AsignacionPlantaItem[];
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudieron consultar las asignaciones.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async listarEventos(operacionId) {
      const res = await fetch(`/api/v1/operaciones/${encodeURIComponent(operacionId)}/eventos`, {
        cache: 'no-store',
      });
      if ((res.status === 404 || res.status === 405) && syntheticEventsFallback) {
        return syntheticEventsFallback.listarEventos(operacionId);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: EventoOperacion[];
        meta?: { estado: EstadoOperacion; version: number; tiempoEfectivoMin: number };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudieron cargar los eventos.',
        };
      }
      const eventos = body.data;
      const last = eventos[eventos.length - 1];
      const estado: EstadoOperacion = !last
        ? 'pendiente'
        : last.tipo === 'finalizacion'
          ? 'finalizada'
          : last.tipo === 'pausa'
            ? 'pausada'
            : 'en_curso';
      return {
        ok: true,
        status: res.status,
        data: {
          estado: body.meta?.estado ?? estado,
          tiempoEfectivoMin: body.meta?.tiempoEfectivoMin ?? computeEffectiveMinutes(eventos),
          version: body.meta?.version ?? eventos.length + 1,
          eventos,
        },
      };
    },

    async registrarEvento(operacionId, input, idempotencyKey) {
      const res = await fetch(`/api/v1/operaciones/${encodeURIComponent(operacionId)}/eventos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      });
      if ((res.status === 404 || res.status === 405) && syntheticEventsFallback) {
        return syntheticEventsFallback.registrarEvento(operacionId, input, idempotencyKey);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: {
          evento: EventoOperacion;
          estado: EstadoOperacion;
          tiempoEfectivoMin?: number;
          version: number;
        };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo registrar el evento.',
        };
      }
      return {
        ok: true,
        status: res.status,
        data: {
          ...body.data,
          tiempoEfectivoMin: body.data.tiempoEfectivoMin ?? 0,
        },
      };
    },

    async registrarAvance(operacionId, input, idempotencyKey) {
      const res = await fetch(`/api/v1/operaciones/${encodeURIComponent(operacionId)}/avances`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          maquinaId: input.maquinaId,
          cantidad: input.cantidad,
          duracionMin: input.duracionMin ?? 1,
          fechaEjecucion: input.fechaEjecucion,
          nota: input.nota ?? null,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { avance: AvanceRecord; saldoOperacion: number; orden?: OrdenListadoItem };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo registrar el avance.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async ajustarAvance(avanceId, input, idempotencyKey) {
      const res = await fetch(`/api/v1/avances/${encodeURIComponent(avanceId)}/ajustes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      });
      const body = (await res.json().catch(() => null)) as {
        data?: { ajuste: AjusteAvanceRecord; avance: AvanceRecord; saldoOperacion: number };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo registrar el ajuste.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },
  };
}
