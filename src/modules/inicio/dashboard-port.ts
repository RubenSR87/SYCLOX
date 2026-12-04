import type { ResumenOperativo } from './dashboard-service';

export type DashboardPortResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; detail: string };

export interface DashboardPort {
  obtenerResumen(filters?: {
    fecha?: string;
    turnoId?: string;
    prioridad?: string;
  }): Promise<DashboardPortResult<ResumenOperativo>>;
}

export type SyntheticDashboardScenario = 'vacio' | 'operativo_50_40_20';

export function createSyntheticDashboardPort(
  scenario: SyntheticDashboardScenario,
): DashboardPort {
  const emptySummary: ResumenOperativo = {
    filtros: { fecha: null, turnoId: null, prioridad: null },
    totalesPorEstado: {
      pendiente: 0,
      programada: 0,
      en_produccion: 0,
      pendiente_calidad: 0,
      entregada: 0,
      activas: 0,
      totalComponentes: 0,
      inspeccionesPendientes: 0,
      cargaProgramadaPct: 0,
    },
    piezasResumen: {
      objetivo: 0,
      procesadas: 0,
      conformes: 0,
      liberadas: 0,
      recibidas: 0,
      entregadas: 0,
    },
    etapas: [
      { id: 'pendiente', nombre: 'Pendiente', detalle: 'Por programar', cantidad: 0, activa: false },
      { id: 'programada', nombre: 'Programada', detalle: 'Asignada a turno', cantidad: 0, activa: false },
      { id: 'en_produccion', nombre: 'En producción', detalle: 'Avance en planta', cantidad: 0, activa: false },
      { id: 'pendiente_calidad', nombre: 'Calidad', detalle: 'Control final', cantidad: 0, activa: false },
      { id: 'entregada', nombre: 'Entregada', detalle: 'Lote despachado', cantidad: 0, activa: false },
    ],
    ordenesPrioritarias: [],
    eventos: [],
    turnosDisponibles: [
      { id: 'turno-manana', nombre: 'Mañana' },
      { id: 'turno-tarde', nombre: 'Tarde' },
    ],
  };

  const populatedSummary: ResumenOperativo = {
    filtros: { fecha: null, turnoId: null, prioridad: null },
    totalesPorEstado: {
      pendiente: 0,
      programada: 0,
      en_produccion: 0,
      pendiente_calidad: 1,
      entregada: 0,
      activas: 1,
      totalComponentes: 6,
      inspeccionesPendientes: 1,
      cargaProgramadaPct: 100,
    },
    piezasResumen: {
      objetivo: 50,
      procesadas: 50,
      conformes: 40,
      liberadas: 40,
      recibidas: 20,
      entregadas: 0,
    },
    etapas: [
      { id: 'pendiente', nombre: 'Pendiente', detalle: 'Por programar', cantidad: 0, activa: false },
      { id: 'programada', nombre: 'Programada', detalle: 'Asignada a turno', cantidad: 0, activa: false },
      { id: 'en_produccion', nombre: 'En producción', detalle: 'Avance en planta', cantidad: 0, activa: false },
      { id: 'pendiente_calidad', nombre: 'Calidad', detalle: 'Control final', cantidad: 1, activa: true },
      { id: 'entregada', nombre: 'Entregada', detalle: 'Lote despachado', cantidad: 0, activa: false },
    ],
    ordenesPrioritarias: [
      {
        id: 'ord-demo-a1',
        numeroOrden: 'OF-DEMO-A1',
        pedidoId: 'ped-demo-a1',
        pedidoItemId: 'item-demo-a1',
        referenciaPedido: 'PED-DEMO-A1',
        empresaId: 'emp-demo-a',
        empresaNombre: 'Minera Sierra Sur',
        componenteId: 'cmp-demo-1',
        numeroParte: 'NP-DEMO-01',
        componenteNombre: 'Buje cónico de prueba NP-DEMO-01',
        foto: 'buje-bronce',
        cantidad: 50,
        saldo: 0,
        completadas: 50,
        fechaRequerida: '2026-12-14',
        prioridad: 'normal',
        estado: 'pendiente_calidad',
        version: 2,
      },
    ],
    eventos: [
      {
        id: 'ev-sint-1',
        titulo: 'OF-DEMO-A1 · Recepción parcial',
        descripcion: '50 procesadas, 40 liberadas y 20 recibidas internamente.',
        tono: 'good',
        enlace: '/produccion/recorrido',
        etiquetaEnlace: 'Ver recorrido',
      },
    ],
    turnosDisponibles: [
      { id: 'turno-manana', nombre: 'Mañana' },
      { id: 'turno-tarde', nombre: 'Tarde' },
    ],
  };

  return {
    async obtenerResumen(filters) {
      const base = scenario === 'vacio' ? emptySummary : populatedSummary;
      return {
        ok: true,
        status: 200,
        data: {
          ...base,
          filtros: {
            fecha: filters?.fecha ?? null,
            turnoId: filters?.turnoId ?? null,
            prioridad: filters?.prioridad ?? null,
          },
        },
      };
    },
  };
}

export const httpDashboardPort: DashboardPort = {
  async obtenerResumen(filters) {
    const params = new URLSearchParams();
    if (filters?.fecha) params.set('fecha', filters.fecha);
    if (filters?.turnoId) params.set('turnoId', filters.turnoId);
    if (filters?.prioridad) params.set('prioridad', filters.prioridad);
    const res = await fetch(`/api/v1/operacion/resumen?${params.toString()}`, {
      cache: 'no-store',
    });
    const body = (await res.json().catch(() => null)) as {
      data?: ResumenOperativo;
      code?: string;
      detail?: string;
    } | null;
    if (!res.ok || !body?.data) {
      return {
        ok: false,
        status: res.status,
        code: body?.code ?? 'ERROR',
        detail: body?.detail ?? 'Error al consultar resumen operativo.',
      };
    }
    return { ok: true, status: res.status, data: body.data };
  },
};
