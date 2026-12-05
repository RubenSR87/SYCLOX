export interface ConsumoVista {
  id: string;
  ordenId: string;
  materialId: string;
  materialNombre: string;
  unidad: 'kg' | 'm' | 'unidad';
  cantidad: string; // original
  cantidadEfectiva: string;
  fecha: string;
  responsableId: string;
  version: number;
}

export interface TotalConsumoVista {
  materialId: string;
  materialNombre: string;
  unidad: 'kg' | 'm' | 'unidad';
  registrado: string;
  previsto: string | null;
}

export interface AjusteConsumoVista {
  id: string;
  consumoId: string;
  cantidadAnterior: string;
  cantidadAplicada: string;
  motivo: string;
  autorId: string;
  creadoEn: string;
}

export type MaterialsPortResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string; detail: string };

export interface MaterialsPort {
  listarConsumos(
    ordenId: string,
    options?: { pagina?: number; limite?: number },
  ): Promise<
    MaterialsPortResult<{
      consumos: ConsumoVista[];
      totales: TotalConsumoVista[];
      ordenCerrada: boolean;
      total?: number;
    }>
  >;
  registrarConsumo(
    ordenId: string,
    input: { materialId: string; unidad: 'kg' | 'm' | 'unidad'; cantidad: string; fecha: string },
    idempotencyKey: string,
  ): Promise<MaterialsPortResult<ConsumoVista>>;
  ajustarConsumo(
    consumoId: string,
    input: { cantidad: string; motivo: string; versionEsperada: number },
    idempotencyKey: string,
  ): Promise<MaterialsPortResult<{ ajuste: AjusteConsumoVista; consumo: ConsumoVista }>>;
}

const MATERIAL_NAMES: Record<string, string> = {
  'mat-bronce-660': 'Bronce SAE 660',
  'mat-acero-4340': 'Acero SAE 4340',
  'mat-acero-42crmo4': 'Acero 42CrMo4',
  'mat-acero-templado': 'Acero templado',
};

function formatDecimal3(val: number): string {
  return val.toFixed(3);
}

function parsePositiveDecimal(raw: string, allowZero = false): number | null {
  const trimmed = raw.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  if (allowZero ? num < 0 : num <= 0) return null;
  return num;
}

export function createSyntheticMaterialsPort(options?: {
  ordenCerrada?: boolean;
}): MaterialsPort {
  const ordenCerrada = options?.ordenCerrada ?? false;

  const consumos: ConsumoVista[] = [
    {
      id: 'cons-demo-1',
      ordenId: 'ord-1054',
      materialId: 'mat-bronce-660',
      materialNombre: 'Bronce SAE 660',
      unidad: 'kg',
      cantidad: '3.500',
      cantidadEfectiva: '3.500',
      fecha: '2026-12-03',
      responsableId: 'usr-materiales-1',
      version: 1,
    },
    {
      id: 'cons-demo-2',
      ordenId: 'ord-1054',
      materialId: 'mat-bronce-660',
      materialNombre: 'Bronce SAE 660',
      unidad: 'm',
      cantidad: '2.000',
      cantidadEfectiva: '2.000',
      fecha: '2026-12-03',
      responsableId: 'usr-materiales-1',
      version: 1,
    },
  ];
  const ajustes: AjusteConsumoVista[] = [];
  const idem = new Map<string, { payload: string; status: number; data: unknown }>();

  function computeTotals(): TotalConsumoVista[] {
    const groups = new Map<string, TotalConsumoVista>();
    for (const c of consumos) {
      const key = `${c.materialId}|${c.unidad}`;
      const existing = groups.get(key);
      const val = Number(c.cantidadEfectiva);
      if (!existing) {
        groups.set(key, {
          materialId: c.materialId,
          materialNombre: c.materialNombre,
          unidad: c.unidad,
          registrado: formatDecimal3(val),
          previsto: c.unidad === 'kg' ? '5.000' : null,
        });
      } else {
        existing.registrado = formatDecimal3(Number(existing.registrado) + val);
      }
    }
    return Array.from(groups.values());
  }

  return {
    async listarConsumos() {
      return {
        ok: true,
        status: 200,
        data: {
          consumos: consumos.map((c) => ({ ...c })),
          totales: computeTotals(),
          ordenCerrada,
        },
      };
    },

    async registrarConsumo(ordenId, input, idempotencyKey) {
      if (ordenCerrada) {
        return {
          ok: false,
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: 'No se pueden registrar consumos en una orden cerrada.',
        };
      }

      const payloadHash = JSON.stringify({ ordenId, input });
      const cached = idem.get(`c:${idempotencyKey}`);
      if (cached) {
        if (cached.payload !== payloadHash) {
          return {
            ok: false,
            status: 409,
            code: 'CLAVE_REUTILIZADA',
            detail: 'Clave reutilizada con otro consumo.',
          };
        }
        return { ok: true, status: 201, data: cached.data as ConsumoVista };
      }

      const parsed = parsePositiveDecimal(input.cantidad, false);
      if (parsed === null) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'La cantidad debe ser un decimal positivo (hasta 3 decimales).',
        };
      }

      const formatted = formatDecimal3(parsed);
      const created: ConsumoVista = {
        id: `cons-sint-${consumos.length + 1}`,
        ordenId,
        materialId: input.materialId,
        materialNombre: MATERIAL_NAMES[input.materialId] ?? input.materialId,
        unidad: input.unidad,
        cantidad: formatted,
        cantidadEfectiva: formatted,
        fecha: input.fecha,
        responsableId: 'usr-materiales-1',
        version: 1,
      };
      consumos.push(created);
      idem.set(`c:${idempotencyKey}`, { payload: payloadHash, status: 201, data: created });
      return { ok: true, status: 201, data: { ...created } };
    },

    async ajustarConsumo(consumoId, input, idempotencyKey) {
      if (ordenCerrada) {
        return {
          ok: false,
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: 'No se pueden ajustar consumos en una orden cerrada.',
        };
      }

      const cons = consumos.find((c) => c.id === consumoId);
      if (!cons) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'Movimiento de consumo no encontrado.',
        };
      }

      if (!input.motivo.trim()) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'El motivo es obligatorio para ajustar un consumo.',
        };
      }

      if (cons.version !== input.versionEsperada) {
        return {
          ok: false,
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'El consumo fue modificado previamente. Recarga para continuar.',
        };
      }

      const parsed = parsePositiveDecimal(input.cantidad, true);
      if (parsed === null) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'La cantidad corregida debe ser mayor o igual a 0.',
        };
      }

      const nextVal = formatDecimal3(parsed);
      const ajuste: AjusteConsumoVista = {
        id: `ajc-sint-${ajustes.length + 1}`,
        consumoId: cons.id,
        cantidadAnterior: cons.cantidadEfectiva,
        cantidadAplicada: nextVal,
        motivo: input.motivo.trim(),
        autorId: 'usr-materiales-1',
        creadoEn: new Date().toISOString(),
      };
      // Conservar cons.cantidad original intacta
      cons.cantidadEfectiva = nextVal;
      cons.version += 1;
      ajustes.push(ajuste);

      void idempotencyKey;
      return { ok: true, status: 201, data: { ajuste, consumo: { ...cons } } };
    },
  };
}

export function createHttpMaterialsPort(fallback?: MaterialsPort): MaterialsPort {
  return {
    async listarConsumos(ordenId, options) {
      const params = new URLSearchParams();
      if (options?.pagina) params.set('pagina', String(options.pagina));
      if (options?.limite) params.set('limite', String(options.limite));
      const qs = params.toString();
      const res = await fetch(
        `/api/v1/ordenes/${encodeURIComponent(ordenId)}/consumos${qs ? `?${qs}` : ''}`,
        { cache: 'no-store' },
      );
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.listarConsumos(ordenId, options);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: ConsumoVista[];
        meta?: { totales?: TotalConsumoVista[]; ordenCerrada?: boolean; total?: number };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'Error al listar consumos.',
        };
      }
      return {
        ok: true,
        status: res.status,
        data: {
          consumos: body.data,
          totales: body.meta?.totales ?? [],
          ordenCerrada: body.meta?.ordenCerrada ?? false,
          total: body.meta?.total ?? body.data.length,
        },
      };
    },

    async registrarConsumo(ordenId, input, idempotencyKey) {
      const res = await fetch(`/api/v1/ordenes/${encodeURIComponent(ordenId)}/consumos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      });
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.registrarConsumo(ordenId, input, idempotencyKey);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: ConsumoVista;
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo registrar el consumo.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async ajustarConsumo(consumoId, input, idempotencyKey) {
      const res = await fetch(`/api/v1/consumos/${encodeURIComponent(consumoId)}/ajustes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      });
      if ((res.status === 404 || res.status === 405) && fallback) {
        return fallback.ajustarConsumo(consumoId, input, idempotencyKey);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: { ajuste: AjusteConsumoVista; consumo: ConsumoVista };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo ajustar el consumo.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },
  };
}
