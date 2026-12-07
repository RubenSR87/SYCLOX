export type ResultadoInspeccion = 'conforme' | 'observada' | 'no_conforme';

export interface MedicionInspeccion {
  caracteristica: string;
  valor: string;
  unidad: string;
  toleranciaMin?: string;
  toleranciaMax?: string;
}

export interface InspeccionVista {
  id: string;
  operacionId?: string | null;
  ordenId: string | null;
  numeroOrden?: string;
  componenteId: string;
  numeroParte?: string;
  loteCodigo: string | null;
  cantidadInspeccionada: number | null;
  mediciones: MedicionInspeccion[];
  fecha: string;
  responsableId: string;
  observacion: string;
  resultado: ResultadoInspeccion;
  resultadoEfectivo: ResultadoInspeccion;
  certificadoEstado: 'pendiente' | 'disponible';
  certificado: { id: string; nombre: string; tipoMime: string; bytes: number } | null;
  liberadoTotal: number;
  version: number;
  versionOrden?: number;
}

export interface EventoTrazabilidad {
  id: string;
  tipo: string;
  ocurridoEn: string;
  referencia: string;
  recursoId: string;
  estado?: string;
}

export interface LiberacionVista {
  id: string;
  inspeccionId: string;
  ordenId: string;
  loteCodigo: string;
  cantidad: number;
  actorId: string;
  creadaEn: string;
}

export type PortResult<T> =
  | {
      ok: true;
      status: number;
      data: T;
      meta?: { total: number; pagina: number; limite: number };
    }
  | { ok: false; status: number; code: string; detail: string };

export interface QualityPort {
  listarInspecciones(filters?: {
    ordenId?: string;
    componenteId?: string;
    resultado?: ResultadoInspeccion | '';
    pagina?: number;
    limite?: number;
  }): Promise<PortResult<InspeccionVista[]>>;
  vincularCertificado(
    inspeccionId: string,
    input: { archivo: File; versionEsperada: number },
  ): Promise<PortResult<InspeccionVista>>;
  crearInspeccion(
    input: {
      ordenId?: string;
      componenteId?: string;
      fecha: string;
      resultado: ResultadoInspeccion;
      observacion: string;
      loteCodigo?: string;
      cantidadInspeccionada?: number;
      mediciones?: MedicionInspeccion[];
    },
    idempotencyKey?: string,
  ): Promise<PortResult<InspeccionVista>>;
  regularizarInspeccion(
    inspeccionId: string,
    input: { resultado: ResultadoInspeccion; motivo: string; versionEsperada: number },
    idempotencyKey?: string,
  ): Promise<PortResult<{ regularizacionId: string; inspeccion: InspeccionVista; versionOrden: number | null }>>;
  liberarLote(
    inspeccionId: string,
    input: { cantidad: number; versionEsperada: number },
    idempotencyKey: string,
  ): Promise<PortResult<{ liberacion: LiberacionVista; version: number }>>;
  consultarTrazabilidad(query: {
    ordenId?: string;
    componenteId?: string;
  }): Promise<PortResult<EventoTrazabilidad[]>>;
}

export interface RecepcionVista {
  id: string;
  ordenId: string;
  liberacionId: string;
  loteCodigo: string;
  cantidad: number;
  referencia: string;
  actorId: string;
  recibidaEn: string;
}

export interface LoteRecepcionResumen {
  liberacionId: string;
  inspeccionId: string;
  loteCodigo: string;
  resultadoEfectivo: ResultadoInspeccion;
  inspeccionadas: number;
  liberadas: number;
  recibidas: number;
  disponibles: number;
  bloqueado: boolean;
  liberadoPorNombre?: string;
  liberadoEn?: string;
  inspeccionadoPorNombre?: string;
  inspeccionFecha?: string;
}

export interface ResumenOrigenRecepcion {
  estadoOrden: string;
  completadas: number;
  cantidad: number;
  totalInspecciones: number;
  totalLiberaciones: number;
}

export interface EntregaClienteVista {
  id: string;
  pedidoId: string;
  ordenId: string;
  empresaId: string;
  componenteId: string;
  fechaEntrega: string;
  referencia: string;
  identificacion: {
    tipo: 'pieza' | 'lote' | 'item';
    codigo: string;
  };
}

export interface ResumenRecepcionesOrden {
  ordenId: string;
  versionOrden: number;
  lotes: LoteRecepcionResumen[];
  recepciones: RecepcionVista[];
  totalRecepciones?: number;
  resumenOrigen?: ResumenOrigenRecepcion;
  entregaCliente?: EntregaClienteVista | null;
}

export interface ReceptionPort {
  listarRecepciones(
    ordenId: string,
    options?: { pagina?: number; limite?: number },
  ): Promise<PortResult<ResumenRecepcionesOrden>>;
  registrarRecepcion(
    ordenId: string,
    input: {
      liberacionId: string;
      cantidad: number;
      referencia: string;
      versionEsperada: number;
    },
    idempotencyKey: string,
  ): Promise<PortResult<{ recepcion: RecepcionVista; version: number }>>;
}

function normalizeRef(value: string): string {
  return value.trim().toUpperCase();
}

export function createSyntheticQualityAndReceptionPorts(options?: {
  ordenId?: string;
  numeroOrden?: string;
  componenteId?: string;
  numeroParte?: string;
}): { qualityPort: QualityPort; receptionPort: ReceptionPort } {
  const ordenId = options?.ordenId ?? 'ord-1054';
  const numeroOrden = options?.numeroOrden ?? 'OP-1054';
  const componenteId = options?.componenteId ?? 'cmp-2048';
  const numeroParte = options?.numeroParte ?? 'NP-2048';

  let versionOrden = 3;
  const inspecciones: InspeccionVista[] = [
    {
      id: 'insp-demo-l1',
      ordenId,
      numeroOrden,
      componenteId,
      numeroParte,
      loteCodigo: 'LOTE-DEMO-01',
      cantidadInspeccionada: 40,
      mediciones: [
        { caracteristica: 'Ø exterior', valor: '185.00', unidad: 'mm', toleranciaMin: '184.98', toleranciaMax: '185.02' },
      ],
      fecha: '2026-12-03',
      responsableId: 'usr-calidad-1',
      observacion: 'Control dimensional conforme para 40 piezas.',
      resultado: 'conforme',
      resultadoEfectivo: 'conforme',
      certificadoEstado: 'pendiente',
      certificado: null,
      liberadoTotal: 40,
      version: 1,
      versionOrden,
    },
    {
      id: 'insp-demo-l2',
      ordenId,
      numeroOrden,
      componenteId,
      numeroParte,
      loteCodigo: 'LOTE-DEMO-02',
      cantidadInspeccionada: 10,
      mediciones: [
        { caracteristica: 'Acabado superficial', valor: 'Ra 1.6', unidad: 'µm', toleranciaMax: 'Ra 0.8' },
      ],
      fecha: '2026-12-03',
      responsableId: 'usr-calidad-1',
      observacion: 'Lote de 10 piezas con acabado fuera de tolerancia.',
      resultado: 'no_conforme',
      resultadoEfectivo: 'no_conforme',
      certificadoEstado: 'pendiente',
      certificado: null,
      liberadoTotal: 0,
      version: 1,
      versionOrden,
    },
  ];

  const liberaciones: LiberacionVista[] = [
    {
      id: 'lib-demo-l1',
      inspeccionId: 'insp-demo-l1',
      ordenId,
      loteCodigo: 'LOTE-DEMO-01',
      cantidad: 40,
      actorId: 'usr-calidad-1',
      creadaEn: '2026-12-03T14:00:00.000Z',
    },
  ];

  const recepciones: RecepcionVista[] = [
    {
      id: 'rec-demo-1',
      ordenId,
      liberacionId: 'lib-demo-l1',
      loteCodigo: 'LOTE-DEMO-01',
      cantidad: 20,
      referencia: 'REC-INT-001',
      actorId: 'usr-admin-1',
      recibidaEn: '2026-12-03T16:00:00.000Z',
    },
  ];

  const eventos: EventoTrazabilidad[] = [
    {
      id: 'traz-1',
      tipo: 'avance_produccion',
      ocurridoEn: '2026-12-03T11:00:00.000Z',
      referencia: `${numeroOrden} · 50 uds. procesadas`,
      recursoId: ordenId,
      estado: 'pendiente_calidad',
    },
    {
      id: 'traz-2',
      tipo: 'inspeccion_calidad',
      ocurridoEn: '2026-12-03T13:00:00.000Z',
      referencia: 'LOTE-DEMO-01 · 40 uds.',
      recursoId: 'insp-demo-l1',
      estado: 'conforme',
    },
    {
      id: 'traz-3',
      tipo: 'liberacion_calidad',
      ocurridoEn: '2026-12-03T14:00:00.000Z',
      referencia: 'LOTE-DEMO-01 · 40 uds. liberadas',
      recursoId: 'lib-demo-l1',
      estado: 'liberada',
    },
    {
      id: 'traz-4',
      tipo: 'recepcion_interna',
      ocurridoEn: '2026-12-03T16:00:00.000Z',
      referencia: 'REC-INT-001 · LOTE-DEMO-01 · 20 uds.',
      recursoId: 'rec-demo-1',
      estado: 'recibida',
    },
    {
      id: 'traz-5',
      tipo: 'inspeccion_calidad',
      ocurridoEn: '2026-12-03T16:30:00.000Z',
      referencia: 'LOTE-DEMO-02 · 10 uds.',
      recursoId: 'insp-demo-l2',
      estado: 'no_conforme',
    },
  ];

  const idemCache = new Map<string, { payload: string; status: number; data: unknown }>();

  const qualityPort: QualityPort = {
    async listarInspecciones(filters) {
      const filtered = inspecciones.filter((insp) => {
        if (
          filters?.ordenId &&
          insp.ordenId !== filters.ordenId &&
          insp.numeroOrden !== filters.ordenId
        ) {
          return false;
        }
        if (filters?.componenteId && insp.componenteId !== filters.componenteId) return false;
        if (filters?.resultado && insp.resultadoEfectivo !== filters.resultado) return false;
        return true;
      });
      return {
        ok: true,
        status: 200,
        data: filtered.map((i) => ({ ...i })),
        meta: { total: filtered.length, pagina: filters?.pagina ?? 1, limite: filters?.limite ?? 50 },
      };
    },

    async vincularCertificado(inspeccionId, input) {
      const insp = inspecciones.find((i) => i.id === inspeccionId);
      if (!insp) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'Inspección no encontrada.',
        };
      }
      if (input.versionEsperada !== insp.version) {
        return {
          ok: false,
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'La inspección cambió de versión. Recarga antes de adjuntar el certificado.',
        };
      }
      insp.version += 1;
      insp.certificadoEstado = 'disponible';
      insp.certificado = {
        id: `arq-cert-${insp.id}`,
        nombre: input.archivo.name || 'certificado.pdf',
        tipoMime: input.archivo.type || 'application/pdf',
        bytes: input.archivo.size,
      };
      return { ok: true, status: 200, data: { ...insp } };
    },

    async crearInspeccion(input) {
      if (!input.ordenId && !input.componenteId) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'Debes indicar una orden o un componente.',
        };
      }
      if (input.ordenId && (!input.loteCodigo?.trim() || !input.cantidadInspeccionada)) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'Las inspecciones de orden requieren código de lote y cantidad inspeccionada.',
        };
      }

      const created: InspeccionVista = {
        id: `insp-sint-${inspecciones.length + 1}`,
        ordenId: input.ordenId ?? null,
        numeroOrden: input.ordenId ? numeroOrden : undefined,
        componenteId: input.componenteId ?? componenteId,
        numeroParte,
        loteCodigo: input.loteCodigo?.trim() ?? null,
        cantidadInspeccionada: input.cantidadInspeccionada ?? null,
        mediciones: input.mediciones ?? [],
        fecha: input.fecha,
        responsableId: 'usr-calidad-1',
        observacion: input.observacion,
        resultado: input.resultado,
        resultadoEfectivo: input.resultado,
        certificadoEstado: 'pendiente',
        certificado: null,
        liberadoTotal: 0,
        version: 1,
        versionOrden,
      };
      inspecciones.push(created);
      eventos.push({
        id: `traz-${eventos.length + 1}`,
        tipo: 'inspeccion_calidad',
        ocurridoEn: new Date().toISOString(),
        referencia: `${created.loteCodigo ?? created.id} · ${created.cantidadInspeccionada ?? 0} uds.`,
        recursoId: created.id,
        estado: created.resultado,
      });
      return { ok: true, status: 201, data: { ...created } };
    },

    async regularizarInspeccion(inspeccionId, input) {
      const insp = inspecciones.find((i) => i.id === inspeccionId);
      if (!insp) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'Inspección no encontrada.',
        };
      }
      if (!input.motivo.trim()) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'El motivo es obligatorio para regularizar.',
        };
      }
      if (insp.version !== input.versionEsperada) {
        return {
          ok: false,
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'La inspección fue actualizada previamente.',
        };
      }

      // Conservar insp.resultado original
      insp.resultadoEfectivo = input.resultado;
      insp.version += 1;
      versionOrden += 1;
      insp.versionOrden = versionOrden;

      eventos.push({
        id: `traz-${eventos.length + 1}`,
        tipo: 'regularizacion_calidad',
        ocurridoEn: new Date().toISOString(),
        referencia: `${insp.loteCodigo ?? insp.id} · ${input.motivo}`,
        recursoId: insp.id,
        estado: input.resultado,
      });

      return {
        ok: true,
        status: 201,
        data: {
          regularizacionId: `reg-sint-${eventos.length}`,
          inspeccion: { ...insp },
          versionOrden,
        },
      };
    },

    async liberarLote(inspeccionId, input, idempotencyKey) {
      const insp = inspecciones.find((i) => i.id === inspeccionId);
      if (!insp) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'Inspección no encontrada.',
        };
      }

      const payloadHash = JSON.stringify({ inspeccionId, input });
      const cached = idemCache.get(`lib:${idempotencyKey}`);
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
          data: cached.data as { liberacion: LiberacionVista; version: number },
        };
      }

      if (insp.resultadoEfectivo !== 'conforme') {
        return {
          ok: false,
          status: 409,
          code: 'CALIDAD_BLOQUEA_RECEPCION',
          detail: `El lote ${insp.loteCodigo ?? insp.id} está "${insp.resultadoEfectivo}" y no puede liberarse.`,
        };
      }
      if (input.versionEsperada !== versionOrden) {
        return {
          ok: false,
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'La versión de orden cambió antes de liberar.',
        };
      }

      const maxInspected = insp.cantidadInspeccionada ?? 0;
      if (input.cantidad <= 0 || insp.liberadoTotal + input.cantidad > maxInspected) {
        return {
          ok: false,
          status: 409,
          code: 'SALDO_INSUFICIENTE',
          detail: 'La cantidad excede el saldo conforme disponible para liberar.',
        };
      }

      insp.liberadoTotal += input.cantidad;
      versionOrden += 1;
      const lib: LiberacionVista = {
        id: `lib-sint-${liberaciones.length + 1}`,
        inspeccionId: insp.id,
        ordenId: insp.ordenId ?? ordenId,
        loteCodigo: insp.loteCodigo ?? 'LOTE',
        cantidad: input.cantidad,
        actorId: 'usr-calidad-1',
        creadaEn: new Date().toISOString(),
      };
      liberaciones.push(lib);
      const data = { liberacion: lib, version: versionOrden };
      idemCache.set(`lib:${idempotencyKey}`, { payload: payloadHash, status: 201, data });
      return { ok: true, status: 201, data };
    },

    async consultarTrazabilidad() {
      return { ok: true, status: 200, data: [...eventos] };
    },
  };

  const receptionPort: ReceptionPort = {
    async listarRecepciones(targetOrdenId) {
      const lotes: LoteRecepcionResumen[] = inspecciones
        .filter((i) => i.ordenId === targetOrdenId || i.numeroOrden === targetOrdenId || targetOrdenId === ordenId)
        .map((insp) => {
          const libs = liberaciones.filter((l) => l.inspeccionId === insp.id);
          const libId = libs[0]?.id ?? `blocked-${insp.id}`;
          const liberadas = libs.reduce((acc, l) => acc + l.cantidad, 0);
          const recibidas = recepciones
            .filter((r) => libs.some((l) => l.id === r.liberacionId))
            .reduce((acc, r) => acc + r.cantidad, 0);
          const bloqueado = insp.resultadoEfectivo !== 'conforme';
          return {
            liberacionId: libId,
            inspeccionId: insp.id,
            loteCodigo: insp.loteCodigo ?? insp.id,
            resultadoEfectivo: insp.resultadoEfectivo,
            inspeccionadas: insp.cantidadInspeccionada ?? 0,
            liberadas,
            recibidas,
            disponibles: bloqueado ? 0 : Math.max(0, liberadas - recibidas),
            bloqueado,
          };
        });

      return {
        ok: true,
        status: 200,
        data: {
          ordenId: targetOrdenId,
          versionOrden,
          lotes,
          recepciones: [...recepciones],
          totalRecepciones: recepciones.length,
        },
      };
    },

    async registrarRecepcion(targetOrdenId, input, idempotencyKey) {
      const payloadHash = JSON.stringify({ targetOrdenId, input });
      const cached = idemCache.get(`rec:${idempotencyKey}`);
      if (cached) {
        if (cached.payload !== payloadHash) {
          return {
            ok: false,
            status: 409,
            code: 'CLAVE_REUTILIZADA',
            detail: 'La clave de recepción fue reutilizada con otros datos.',
          };
        }
        return {
          ok: true,
          status: 201,
          data: cached.data as { recepcion: RecepcionVista; version: number },
        };
      }

      const lib = liberaciones.find((l) => l.id === input.liberacionId);
      const insp = lib
        ? inspecciones.find((i) => i.id === lib.inspeccionId)
        : inspecciones.find((i) => `blocked-${i.id}` === input.liberacionId);

      if (!insp) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'La liberación o lote indicado no existe.',
        };
      }

      if (insp.resultadoEfectivo !== 'conforme' || !lib) {
        return {
          ok: false,
          status: 409,
          code: 'CALIDAD_BLOQUEA_RECEPCION',
          detail: `El lote ${insp.loteCodigo ?? insp.id} está bloqueado por Calidad (${insp.resultadoEfectivo}).`,
        };
      }

      if (input.versionEsperada !== versionOrden) {
        return {
          ok: false,
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'La orden cambió de versión antes de confirmar la recepción.',
        };
      }

      const normalizedRef = normalizeRef(input.referencia);
      if (!normalizedRef) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'La referencia de recepción es obligatoria.',
        };
      }

      const duplicate = recepciones.some(
        (r) =>
          r.loteCodigo === lib.loteCodigo &&
          normalizeRef(r.referencia) === normalizedRef,
      );
      if (duplicate) {
        return {
          ok: false,
          status: 409,
          code: 'RECEPCION_DUPLICADA',
          detail: `La referencia "${normalizedRef}" ya fue registrada para el lote ${lib.loteCodigo}.`,
        };
      }

      const yaRecibidas = recepciones
        .filter((r) => r.liberacionId === lib.id)
        .reduce((acc, r) => acc + r.cantidad, 0);
      const disponibles = Math.max(0, lib.cantidad - yaRecibidas);
      if (input.cantidad <= 0 || !Number.isInteger(input.cantidad) || input.cantidad > disponibles) {
        return {
          ok: false,
          status: 409,
          code: 'SALDO_INSUFICIENTE',
          detail: `La cantidad (${input.cantidad}) supera las ${disponibles} piezas disponibles del lote ${lib.loteCodigo}.`,
        };
      }

      versionOrden += 1;
      const recepcion: RecepcionVista = {
        id: `rec-sint-${recepciones.length + 1}`,
        ordenId: targetOrdenId,
        liberacionId: lib.id,
        loteCodigo: lib.loteCodigo,
        cantidad: input.cantidad,
        referencia: input.referencia.trim(),
        actorId: 'usr-admin-1',
        recibidaEn: new Date().toISOString(),
      };
      recepciones.push(recepcion);
      eventos.push({
        id: `traz-${eventos.length + 1}`,
        tipo: 'recepcion_interna',
        ocurridoEn: recepcion.recibidaEn,
        referencia: `${recepcion.referencia} · ${recepcion.loteCodigo} · ${recepcion.cantidad} uds.`,
        recursoId: recepcion.id,
        estado: 'recibida',
      });

      const data = { recepcion, version: versionOrden };
      idemCache.set(`rec:${idempotencyKey}`, { payload: payloadHash, status: 201, data });
      return { ok: true, status: 201, data };
    },
  };

  return { qualityPort, receptionPort };
}

export function createHttpQualityPort(fallback?: QualityPort): QualityPort {
  return {
    async listarInspecciones(filters) {
      const params = new URLSearchParams();
      if (filters?.ordenId) params.set('ordenId', filters.ordenId);
      if (filters?.componenteId) params.set('componenteId', filters.componenteId);
      if (filters?.resultado) params.set('resultado', filters.resultado);
      if (filters?.pagina) params.set('pagina', String(filters.pagina));
      if (filters?.limite) params.set('limite', String(filters.limite));
      const res = await fetch(`/api/v1/calidad/inspecciones?${params.toString()}`, {
        cache: 'no-store',
      });
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.listarInspecciones(filters);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: InspeccionVista[];
        meta?: { total?: number; pagina?: number; limite?: number };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'Error al listar inspecciones.',
        };
      }
      return {
        ok: true,
        status: res.status,
        data: body.data,
        meta: {
          total: body.meta?.total ?? body.data.length,
          pagina: body.meta?.pagina ?? filters?.pagina ?? 1,
          limite: body.meta?.limite ?? filters?.limite ?? 20,
        },
      };
    },

    async vincularCertificado(inspeccionId, input) {
      const form = new FormData();
      form.set('versionEsperada', String(input.versionEsperada));
      form.set('archivo', input.archivo);
      const res = await fetch(
        `/api/v1/calidad/inspecciones/${encodeURIComponent(inspeccionId)}/certificado`,
        {
          method: 'PUT',
          body: form,
        },
      );
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.vincularCertificado(inspeccionId, input);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: InspeccionVista;
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo adjuntar el certificado.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async crearInspeccion(input, idempotencyKey) {
      const res = await fetch('/api/v1/calidad/inspecciones', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        },
        body: JSON.stringify(input),
      });
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.crearInspeccion(input, idempotencyKey);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: InspeccionVista;
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo crear la inspección.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async regularizarInspeccion(inspeccionId, input, idempotencyKey) {
      const res = await fetch(
        `/api/v1/calidad/inspecciones/${encodeURIComponent(inspeccionId)}/regularizaciones`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
          },
          body: JSON.stringify(input),
        },
      );
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.regularizarInspeccion(inspeccionId, input, idempotencyKey);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: { regularizacionId: string; inspeccion: InspeccionVista; versionOrden: number | null };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo regularizar la inspección.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async liberarLote(inspeccionId, input, idempotencyKey) {
      const res = await fetch(
        `/api/v1/calidad/inspecciones/${encodeURIComponent(inspeccionId)}/liberaciones`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(input),
        },
      );
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.liberarLote(inspeccionId, input, idempotencyKey);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: { liberacion: LiberacionVista; version: number };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo liberar el lote.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async consultarTrazabilidad(query) {
      const params = new URLSearchParams();
      if (query.ordenId) params.set('ordenId', query.ordenId);
      if (query.componenteId) params.set('componenteId', query.componenteId);
      const res = await fetch(`/api/v1/trazabilidad?${params.toString()}`, { cache: 'no-store' });
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.consultarTrazabilidad(query);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: EventoTrazabilidad[];
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo consultar la trazabilidad.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },
  };
}

export function createHttpReceptionPort(fallback?: ReceptionPort): ReceptionPort {
  return {
    async listarRecepciones(ordenId, options) {
      const params = new URLSearchParams();
      if (options?.pagina) params.set('pagina', String(options.pagina));
      if (options?.limite) params.set('limite', String(options.limite));
      const qs = params.toString();
      const res = await fetch(
        `/api/v1/ordenes/${encodeURIComponent(ordenId)}/recepciones${qs ? `?${qs}` : ''}`,
        { cache: 'no-store' },
      );
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.listarRecepciones(ordenId, options);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: RecepcionVista[];
        meta?: {
          lotes?: LoteRecepcionResumen[];
          versionOrden?: number;
          total?: number;
          resumenOrigen?: ResumenOrigenRecepcion;
          entregaCliente?: EntregaClienteVista | null;
        };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudieron listar las recepciones.',
        };
      }
      return {
        ok: true,
        status: res.status,
        data: {
          ordenId,
          versionOrden: body.meta?.versionOrden ?? 1,
          lotes: body.meta?.lotes ?? [],
          recepciones: body.data,
          totalRecepciones: body.meta?.total ?? body.data.length,
          resumenOrigen: body.meta?.resumenOrigen,
          entregaCliente: body.meta?.entregaCliente ?? null,
        },
      };
    },

    async registrarRecepcion(ordenId, input, idempotencyKey) {
      const res = await fetch(`/api/v1/ordenes/${encodeURIComponent(ordenId)}/recepciones`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      });
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.registrarRecepcion(ordenId, input, idempotencyKey);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: { recepcion: RecepcionVista; version: number };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo registrar la recepción.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },
  };
}
