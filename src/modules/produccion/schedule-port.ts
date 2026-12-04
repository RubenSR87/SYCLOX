import type { PrioridadOrden } from '@/server/db/types';
import type { OperacionVista, ProgramacionVista } from './schedule-service';

export type SchedulePortResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; detail: string };

export interface SaveScheduleInput {
  prioridad: PrioridadOrden;
  fechaPrevista: string | null;
  versionEsperada: number;
  operaciones: {
    id?: string;
    secuencia: number;
    procesoId: string;
    maquinaId: string;
    operarioId: string;
    fecha: string;
    turnoId?: string | null;
    inicio?: string | null;
    fin?: string | null;
  }[];
  confirmarConflicto?: boolean;
  motivo?: string;
}

export interface SchedulePort {
  obtenerProgramacion(ordenId: string): Promise<SchedulePortResult<ProgramacionVista>>;
  guardarProgramacion(
    ordenId: string,
    input: SaveScheduleInput,
  ): Promise<SchedulePortResult<ProgramacionVista>>;
}

export function createSyntheticSchedulePort(options?: {
  initialOperations?: OperacionVista[];
  allowOverlap?: boolean;
}): SchedulePort {
  const allowOverlap = options?.allowOverlap ?? false;
  let version = 1;
  let prioridad: PrioridadOrden = 'normal';
  let fechaPrevista: string | null = '2026-12-14';
  let operaciones: OperacionVista[] = options?.initialOperations
    ? [...options.initialOperations]
    : [];

  const occupiedOtherSlots = [
    {
      ordenRef: 'OP-1054',
      maquinaId: 'maq-cnc-02',
      operarioId: 'usr-operario-1',
      fecha: '2026-12-02',
      turnoId: 'turno-manana',
    },
  ];

  const baseOpciones: ProgramacionVista['opciones'] = {
    procesos: [
      { id: 'proc-corte', nombre: 'Corte' },
      { id: 'proc-cnc', nombre: 'Mecanizado CNC' },
      { id: 'proc-rectificado', nombre: 'Rectificado' },
    ],
    maquinas: [
      { id: 'maq-cnc-01', nombre: 'Torno CNC-01', area: 'Mecanizado' },
      { id: 'maq-cnc-02', nombre: 'Torno CNC-02', area: 'Mecanizado' },
      { id: 'maq-rect-01', nombre: 'Rectificadora R-01', area: 'Acabado' },
    ],
    operarios: [
      { id: 'usr-operario-1', nombre: 'Julio Quispe' },
      { id: 'usr-operario-2', nombre: 'Marco Diaz' },
    ],
    turnos: [
      { id: 'turno-manana', nombre: 'Mañana', horaInicio: '06:00', horaFin: '14:00' },
      { id: 'turno-tarde', nombre: 'Tarde', horaInicio: '14:00', horaFin: '22:00' },
    ],
  };

  function currentView(ordenId: string): ProgramacionVista {
    return {
      ordenId,
      numeroOrden: ordenId === 'ord-demo-a1' ? 'OP-DEMO-A1' : ordenId,
      estadoOrden: operaciones.length > 0 ? 'programada' : 'pendiente',
      prioridad,
      fechaPrevista,
      version,
      operaciones: [...operaciones].sort((a, b) => a.secuencia - b.secuencia),
      opciones: baseOpciones,
    };
  }

  return {
    async obtenerProgramacion(ordenId) {
      return { ok: true, status: 200, data: currentView(ordenId) };
    },

    async guardarProgramacion(ordenId, input) {
      if (input.versionEsperada !== version) {
        return {
          ok: false,
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'La versión de programación está obsoleta. Se conserva el plan vigente.',
        };
      }

      if (input.operaciones.length === 0) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'Debes programar al menos una operación.',
        };
      }

      const sequences = new Set<number>();
      for (const op of input.operaciones) {
        if (!Number.isInteger(op.secuencia) || op.secuencia < 1 || sequences.has(op.secuencia)) {
          return {
            ok: false,
            status: 422,
            code: 'DATOS_INVALIDOS',
            detail: 'Las secuencias deben ser enteros positivos únicos.',
          };
        }
        sequences.add(op.secuencia);
      }

      // Solapes contra otras órdenes o dentro de la misma agenda
      if (!allowOverlap) {
        for (let i = 0; i < input.operaciones.length; i++) {
          const cand = input.operaciones[i];
          const external = occupiedOtherSlots.find(
            (slot) =>
              slot.fecha === cand.fecha &&
              (slot.turnoId === (cand.turnoId ?? null) || !cand.turnoId) &&
              (slot.maquinaId === cand.maquinaId || slot.operarioId === cand.operarioId),
          );
          if (external) {
            return {
              ok: false,
              status: 409,
              code: 'CONFLICTO_PROGRAMACION',
              detail: `Conflicto con ${external.ordenRef} el ${cand.fecha}. Los solapes están bloqueados en el MVP.`,
            };
          }
          for (let j = i + 1; j < input.operaciones.length; j++) {
            const peer = input.operaciones[j];
            if (
              peer.fecha === cand.fecha &&
              (peer.turnoId ?? null) === (cand.turnoId ?? null) &&
              (peer.maquinaId === cand.maquinaId || peer.operarioId === cand.operarioId)
            ) {
              return {
                ok: false,
                status: 409,
                code: 'CONFLICTO_PROGRAMACION',
                detail: `Solape interno de máquina u operario el ${cand.fecha}.`,
              };
            }
          }
        }
      }

      // Conservar operaciones con historial
      const existingWithHistory = operaciones.filter((op) => op.tieneAvances);
      const incomingIds = new Set(input.operaciones.map((op) => op.id).filter(Boolean));
      if (existingWithHistory.some((op) => !incomingIds.has(op.id))) {
        return {
          ok: false,
          status: 409,
          code: 'PROGRAMACION_CON_HISTORIAL',
          detail: 'No se puede eliminar una operación con historial registrado.',
        };
      }

      prioridad = input.prioridad;
      fechaPrevista = input.fechaPrevista;
      version += 1;
      operaciones = input.operaciones
        .map((op, idx) => {
          const prev = op.id ? operaciones.find((p) => p.id === op.id) : undefined;
          return {
            id: op.id ?? `op-sint-${version}-${idx + 1}`,
            ordenId,
            secuencia: op.secuencia,
            procesoId: op.procesoId,
            procesoNombre:
              baseOpciones.procesos.find((p) => p.id === op.procesoId)?.nombre ?? op.procesoId,
            maquinaId: op.maquinaId,
            maquinaNombre:
              baseOpciones.maquinas.find((m) => m.id === op.maquinaId)?.nombre ?? op.maquinaId,
            operarioId: op.operarioId,
            operarioNombre:
              baseOpciones.operarios.find((u) => u.id === op.operarioId)?.nombre ?? op.operarioId,
            fecha: op.fecha,
            turnoId: op.turnoId ?? null,
            turnoNombre:
              baseOpciones.turnos.find((t) => t.id === op.turnoId)?.nombre ?? op.turnoId ?? null,
            inicio: op.inicio ?? null,
            fin: op.fin ?? null,
            cantidadObjetivo: 50,
            saldo: prev ? prev.saldo : 50,
            tieneAvances: prev ? prev.tieneAvances : false,
          };
        })
        .sort((a, b) => a.secuencia - b.secuencia);

      return { ok: true, status: 200, data: currentView(ordenId) };
    },
  };
}

export const httpSchedulePort: SchedulePort = {
  async obtenerProgramacion(ordenId) {
    const res = await fetch(`/api/v1/ordenes/${encodeURIComponent(ordenId)}/programacion`, {
      cache: 'no-store',
    });
    const body = (await res.json().catch(() => null)) as {
      data?: ProgramacionVista;
      code?: string;
      detail?: string;
    } | null;
    if (!res.ok || !body?.data) {
      return {
        ok: false,
        status: res.status,
        code: body?.code ?? 'ERROR',
        detail: body?.detail ?? 'No se pudo cargar la programación.',
      };
    }
    return { ok: true, status: res.status, data: body.data };
  },

  async guardarProgramacion(ordenId, input) {
    const res = await fetch(`/api/v1/ordenes/${encodeURIComponent(ordenId)}/programacion`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const body = (await res.json().catch(() => null)) as {
      data?: ProgramacionVista;
      code?: string;
      detail?: string;
    } | null;
    if (!res.ok || !body?.data) {
      return {
        ok: false,
        status: res.status,
        code: body?.code ?? 'ERROR',
        detail: body?.detail ?? 'No se pudo guardar la programación.',
      };
    }
    return { ok: true, status: res.status, data: body.data };
  },
};
