import type { OrdenRecord, SycloxDatabase } from '@/server/db/types';

type Evento = Readonly<{
  tipo: 'inicio' | 'pausa' | 'reanudacion' | 'finalizacion';
  minuto: number;
}>;

type Operacion = Readonly<{
  id: string;
  nombre: string;
  maquina: string;
  responsable: string;
  avances: readonly number[];
  eventos: readonly Evento[];
}>;

type CasoDeProduccion = Readonly<{
  referencia: string;
  orden: string;
  componente: string;
  objetivo: number;
  operaciones: readonly [Operacion, ...Operacion[]];
  lotes: readonly {
    codigo: string;
    inspeccionadas: number;
    resultado: 'conforme' | 'no_conforme';
    liberadas: number;
    recepciones: readonly number[];
  }[];
}>;

const casoSintetico = {
  referencia: 'PED-DEMO-A1',
  orden: 'OF-DEMO-A1',
  componente: 'NP-DEMO-01',
  objetivo: 50,
  operaciones: [
    {
      id: 'op-demo-1', nombre: 'Torneado', maquina: 'Torno de prueba',
      responsable: 'Operario de prueba A', avances: [30, 20],
      eventos: [
        { tipo: 'inicio', minuto: 0 },
        { tipo: 'pausa', minuto: 35 },
        { tipo: 'reanudacion', minuto: 45 },
        { tipo: 'finalizacion', minuto: 75 },
      ],
    },
    {
      id: 'op-demo-2', nombre: 'Acabado', maquina: 'Estación de prueba',
      responsable: 'Operario de prueba B', avances: [40, 10],
      eventos: [
        { tipo: 'inicio', minuto: 80 },
        { tipo: 'finalizacion', minuto: 120 },
      ],
    },
  ],
  lotes: [
    { codigo: 'LOTE-DEMO-01', inspeccionadas: 40, resultado: 'conforme', liberadas: 40, recepciones: [20] },
    { codigo: 'LOTE-DEMO-02', inspeccionadas: 10, resultado: 'no_conforme', liberadas: 0, recepciones: [] },
  ],
} as const satisfies CasoDeProduccion;

function tiempoEfectivo(eventos: readonly Evento[]) {
  let inicio = 0;
  let total = 0;

  for (const { tipo, minuto } of eventos) {
    if (tipo === 'inicio' || tipo === 'reanudacion') {
      inicio = minuto;
    } else {
      total += minuto - inicio;
    }
  }

  return total;
}

// Proyección de un caso cerrado de ejecución. La validación de comandos pertenece a B2-02.
export function consultarRecorridoSintetico(caso: CasoDeProduccion = casoSintetico) {
  const operaciones = caso.operaciones.map(({ eventos, avances, ...operacion }) => ({
    ...operacion,
    procesadas: avances.reduce((total, cantidad) => total + cantidad, 0),
    tiempoEfectivoMin: tiempoEfectivo(eventos),
  }));
  const lotes = caso.lotes.map(({ recepciones, ...lote }) => {
    const recibidas = recepciones.reduce((total, cantidad) => total + cantidad, 0);

    return {
      ...lote,
      recibidas,
      disponibles: lote.resultado === 'conforme' ? lote.liberadas - recibidas : 0,
    };
  });

  return {
    esSintetico: true as const,
    referencia: caso.referencia,
    orden: caso.orden,
    componente: caso.componente,
    objetivo: caso.objetivo,
    procesadas: operaciones.at(-1)!.procesadas,
    conformes: lotes.reduce((total, lote) => total + (lote.resultado === 'conforme' ? lote.inspeccionadas : 0), 0),
    liberadas: lotes.reduce((total, lote) => total + lote.liberadas, 0),
    recibidas: lotes.reduce((total, lote) => total + lote.recibidas, 0),
    operaciones,
    lotes,
  };
}

function tiempoEfectivoFromEventos(
  eventos: readonly { tipo: string; secuencia: number; ocurridoEn: string }[],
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
  return Math.round(totalMs / 60_000);
}

export function proyectarRecorridoOrden(db: SycloxDatabase, orden: OrdenRecord) {
  const pedido = db.pedidosAceptados.find((p) => p.id === orden.pedidoId);
  const comp = db.componentes.find((c) => c.id === orden.componenteId);

  const opsOrden = db.operaciones
    .filter((op) => op.ordenId === orden.id)
    .sort((a, b) => a.secuencia - b.secuencia);

  const operaciones = opsOrden.map((op) => {
    const proc = db.procesos.find((p) => p.id === op.procesoId);
    const maq = db.maquinas.find((m) => m.id === op.maquinaId);
    const operario = db.usuarios.find((u) => u.id === op.operarioId);
    const eventos = (db.eventosOperacion ?? []).filter((e) => e.operacionId === op.id);
    const avances = db.avances.filter((a) => a.operacionId === op.id);
    const duracionAvancesMin = avances.reduce((acc, a) => acc + a.duracionMinEfectiva, 0);
    const relojMin = tiempoEfectivoFromEventos(eventos);

    return {
      id: op.id,
      nombre: proc?.nombre ?? op.procesoId,
      maquina: maq?.nombre ?? op.maquinaId,
      responsable: operario?.nombre ?? op.operarioId,
      procesadas: Math.max(0, op.cantidadObjetivo - op.saldo),
      tiempoEfectivoMin: eventos.length > 0 ? relojMin : duracionAvancesMin,
    };
  });

  const finalOp =
    (orden.operacionFinalId
      ? operaciones.find((op) => op.id === orden.operacionFinalId)
      : undefined) ?? operaciones.at(-1);

  const recepcionesOrden = (db.recepciones ?? []).filter((r) => r.ordenId === orden.id);
  const liberacionesOrden = (db.liberaciones ?? []).filter((l) => l.ordenId === orden.id);
  const lotes = db.inspecciones
    .filter((insp) => insp.ordenId === orden.id)
    .map((insp) => {
      const codigo = insp.loteCodigo ?? insp.id;
      const liberadas = liberacionesOrden
        .filter((l) => l.inspeccionId === insp.id)
        .reduce((acc, l) => acc + l.cantidad, 0);
      const recibidas = recepcionesOrden
        .filter((r) => r.loteCodigo === codigo)
        .reduce((acc, r) => acc + r.cantidad, 0);
      const conforme = insp.resultadoEfectivo === 'conforme';
      return {
        codigo,
        inspeccionadas: insp.cantidadInspeccionada ?? 0,
        resultado: (conforme ? 'conforme' : 'no_conforme') as 'conforme' | 'no_conforme',
        liberadas,
        recibidas,
        disponibles: conforme ? Math.max(0, liberadas - recibidas) : 0,
      };
    });

  return {
    esSintetico: false as const,
    referencia: pedido?.referencia ?? orden.pedidoId,
    orden: orden.numeroOrden,
    componente: comp?.numeroParte ?? orden.componenteId,
    estado: orden.estado,
    objetivo: orden.cantidad,
    procesadas: finalOp ? finalOp.procesadas : Math.max(0, orden.cantidad - orden.saldo),
    conformes: lotes.reduce((acc, lote) => acc + (lote.resultado === 'conforme' ? lote.inspeccionadas : 0), 0),
    liberadas: liberacionesOrden.reduce((acc, l) => acc + l.cantidad, 0),
    recibidas: recepcionesOrden.reduce((acc, r) => acc + r.cantidad, 0),
    operaciones,
    lotes,
  };
}
