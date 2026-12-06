import type { Actor } from '@/server/auth/actor';
import { canAccessEmpresa, hasPermission, requirePermission } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import { DomainError } from '@/server/http/problem';
import { toOrdenListadoItem, type OrdenListadoItem } from '@/modules/produccion/orders-service';

export interface ResumenOperativo {
  filtros: {
    fecha: string | null;
    turnoId: string | null;
    prioridad: string | null;
  };
  totalesPorEstado: {
    pendiente: number;
    programada: number;
    en_produccion: number;
    pendiente_calidad: number;
    entregada: number;
    activas: number;
    totalComponentes: number;
    inspeccionesPendientes: number;
    cargaProgramadaPct: number;
  };
  piezasPorOrden?: ({ ordenId: string } & ResumenOperativo['piezasResumen'])[];
  piezasResumen: {
    objetivo: number;
    procesadas: number;
    conformes: number;
    liberadas: number;
    recibidas: number;
    entregadas: number;
  };
  etapas: {
    id: string;
    nombre: string;
    detalle: string;
    cantidad: number;
    activa: boolean;
  }[];
  ordenesPrioritarias: OrdenListadoItem[];
  eventos: {
    id: string;
    titulo: string;
    descripcion: string;
    tono: 'warning' | 'good' | 'neutral';
    enlace: string;
    etiquetaEnlace: string;
  }[];
  turnosDisponibles: { id: string; nombre: string }[];
}

export async function obtenerResumenOperativo(
  actor: Actor,
  filters: { fecha?: string; turnoId?: string; prioridad?: string },
): Promise<ResumenOperativo> {
  requirePermission(actor, 'produccion.resumen.leer');

  const fecha = filters.fecha?.trim() || null;
  if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'El parámetro fecha debe tener formato YYYY-MM-DD.',
      errors: [{ campo: 'fecha', mensaje: 'Formato YYYY-MM-DD requerido.' }],
    });
  }

  const turnoId = filters.turnoId?.trim() || null;
  const prioridad = filters.prioridad?.trim() || null;

  const db = await readState();

  const ordenesEnAmbito = db.ordenes.filter((orden) => {
    if (!canAccessEmpresa(actor, orden.empresaId)) return false;

    if (fecha || turnoId) {
      const ops = db.operaciones.filter((op) => op.ordenId === orden.id);
      const matchesOp = ops.some(
        (op) => (!fecha || op.fecha === fecha) && (!turnoId || op.turnoId === turnoId),
      );
      if (!matchesOp) return false;
    }

    if (prioridad === 'alta' && orden.prioridad !== 'alta') return false;
    if (prioridad === 'normal' && orden.prioridad !== 'normal') return false;
    if (prioridad === 'en_produccion' && orden.estado !== 'en_produccion') return false;

    return true;
  });

  const totalesPorEstado = {
    pendiente: ordenesEnAmbito.filter((o) => o.estado === 'pendiente').length,
    programada: ordenesEnAmbito.filter((o) => o.estado === 'programada').length,
    en_produccion: ordenesEnAmbito.filter((o) => o.estado === 'en_produccion').length,
    pendiente_calidad: ordenesEnAmbito.filter((o) => o.estado === 'pendiente_calidad').length,
    entregada: ordenesEnAmbito.filter((o) => o.estado === 'entregada').length,
    activas: ordenesEnAmbito.filter((o) => o.estado !== 'entregada').length,
    totalComponentes: hasPermission(actor, 'catalogo.leer') ? db.componentes.length : 0,
    inspeccionesPendientes: hasPermission(actor, 'calidad.inspecciones.leer')
      ? db.inspecciones.filter((insp) => {
          const ord = insp.ordenId ? db.ordenes.find((o) => o.id === insp.ordenId) : null;
          if (ord && !canAccessEmpresa(actor, ord.empresaId)) return false;
          return insp.resultadoEfectivo !== 'conforme';
        }).length
      : 0,
    cargaProgramadaPct:
      ordenesEnAmbito.length > 0
        ? Math.min(
            100,
            Math.round(
              (ordenesEnAmbito.filter((o) => o.estado !== 'pendiente' && o.estado !== 'entregada')
                .length /
                Math.max(1, ordenesEnAmbito.filter((o) => o.estado !== 'entregada').length)) *
                100,
            ),
          )
        : 0,
  };

  const etapas = [
    {
      id: 'pendiente',
      nombre: 'Pendiente',
      detalle: 'Por programar',
      cantidad: totalesPorEstado.pendiente,
      activa: false,
    },
    {
      id: 'programada',
      nombre: 'Programada',
      detalle: 'Asignada a turno',
      cantidad: totalesPorEstado.programada,
      activa: false,
    },
    {
      id: 'en_produccion',
      nombre: 'En producción',
      detalle: 'Avance en planta',
      cantidad: totalesPorEstado.en_produccion,
      activa: totalesPorEstado.en_produccion > 0,
    },
    {
      id: 'pendiente_calidad',
      nombre: 'Calidad y recepción',
      detalle: 'Control, liberación y recepción',
      cantidad: totalesPorEstado.pendiente_calidad,
      activa: false,
    },
    {
      id: 'entregada',
      nombre: 'Entregada',
      detalle: 'Lote despachado',
      cantidad: totalesPorEstado.entregada,
      activa: false,
    },
  ];

  const ordenesPrioritarias = [...ordenesEnAmbito]
    .filter((o) => o.estado !== 'entregada')
    .sort((a, b) => {
      if (a.prioridad !== b.prioridad) return a.prioridad === 'alta' ? -1 : 1;
      const dateCmp = a.fechaRequerida.localeCompare(b.fechaRequerida);
      if (dateCmp !== 0) return dateCmp;
      return a.id.localeCompare(b.id);
    })
    .slice(0, 6)
    .map((o) => toOrdenListadoItem(db, o));

  const visibleOrderIds = new Set(ordenesEnAmbito.map((o) => o.id));

  const piezasPorOrden = ordenesEnAmbito.map((order) => ({
    ordenId: order.id,
    objetivo: order.cantidad,
    procesadas: Math.max(0, order.cantidad - order.saldo),
    conformes: db.inspecciones
      .filter((row) => row.ordenId === order.id && row.resultadoEfectivo === 'conforme')
      .reduce((total, row) => total + (row.cantidadInspeccionada ?? 0), 0),
    liberadas: (db.liberaciones ?? [])
      .filter((row) => row.ordenId === order.id)
      .reduce((total, row) => total + row.cantidad, 0),
    recibidas: (db.recepciones ?? [])
      .filter((row) => row.ordenId === order.id)
      .reduce((total, row) => total + row.cantidad, 0),
    entregadas: order.estado === 'entregada' ? order.cantidad : 0,
  }));
  const piezasResumen = piezasPorOrden.reduce((total, row) => ({
    objetivo: total.objetivo + row.objetivo,
    procesadas: total.procesadas + row.procesadas,
    conformes: total.conformes + row.conformes,
    liberadas: total.liberadas + row.liberadas,
    recibidas: total.recibidas + row.recibidas,
    entregadas: total.entregadas + row.entregadas,
  }), { objetivo: 0, procesadas: 0, conformes: 0, liberadas: 0, recibidas: 0, entregadas: 0 });

  const eventos: ResumenOperativo['eventos'] = [];

  for (const av of [...db.avances].sort((a, b) => b.fechaEjecucion.localeCompare(a.fechaEjecucion))) {
    if (!visibleOrderIds.has(av.ordenId)) continue;
    const orden = db.ordenes.find((o) => o.id === av.ordenId);
    if (!orden) continue;
    const maq = db.maquinas.find((m) => m.id === av.maquinaId)?.nombre ?? av.maquinaId;
    eventos.push({
      id: `ev-av-${av.id}`,
      titulo: `${orden.numeroOrden} · ${maq}`,
      descripcion: `Avance efectivo: ${av.cantidadEfectiva} uds. (saldo de orden: ${orden.saldo} uds.).`,
      tono: orden.saldo === 0 ? 'good' : 'neutral',
      enlace: `/produccion/${orden.numeroOrden}/avances`,
      etiquetaEnlace: 'Ver avances',
    });
    if (eventos.length >= 4) break;
  }

  return {
    filtros: { fecha, turnoId, prioridad },
    totalesPorEstado,
    piezasResumen,
    piezasPorOrden,
    etapas,
    ordenesPrioritarias,
    eventos,
    turnosDisponibles: db.turnos.map((t) => ({ id: t.id, nombre: t.nombre })),
  };
}
