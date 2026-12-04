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
