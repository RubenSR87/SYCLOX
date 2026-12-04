import type { EstadoOrden, PrioridadOrden } from '@/server/db/types';
import type { OrdenListadoItem, PedidoAceptadoResumen } from './orders-service';

export type OrdersPortResult<T> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      status: number;
      code: string;
      detail: string;
      errors?: { campo: string; mensaje: string }[];
    };

export interface CreateOrderInput {
  pedidoId: string;
  pedidoItemId?: string;
  componenteId: string;
  cantidad: number;
  fechaRequerida: string;
  prioridad?: PrioridadOrden;
}

export interface UpdateOrderInput {
  cantidad?: number;
  fechaRequerida?: string;
  prioridad?: PrioridadOrden;
  versionEsperada: number;
}

export interface OrdersPort {
  listarReferenciasAceptadas(query?: string): Promise<OrdersPortResult<PedidoAceptadoResumen[]>>;
  listarOrdenes(filters?: {
    estado?: EstadoOrden | '';
    desde?: string;
    hasta?: string;
    prioridad?: PrioridadOrden | '';
    pagina?: number;
    limite?: number;
  }): Promise<OrdersPortResult<{ items: OrdenListadoItem[]; total: number }>>;
  obtenerOrden(ordenId: string): Promise<OrdersPortResult<OrdenListadoItem>>;
  crearOrden(
    input: CreateOrderInput,
    idempotencyKey: string,
  ): Promise<OrdersPortResult<OrdenListadoItem>>;
  editarOrden(ordenId: string, patch: UpdateOrderInput): Promise<OrdersPortResult<OrdenListadoItem>>;
}

export function createSyntheticOrdersPort(options?: {
  allowedEmpresaIds?: string[] | null;
}): OrdersPort {
  const allowedEmpresas = options?.allowedEmpresaIds ?? null;

  const pedidos: PedidoAceptadoResumen[] = [
    {
      id: 'ped-demo-a1',
      empresaId: 'emp-demo-a',
      empresaNombre: 'Minera Sierra Sur',
      referencia: 'PED-DEMO-A1',
      fechaAceptacion: '2026-11-25',
      fechaAprobada: '2026-12-14',
      items: [
        {
          id: 'item-demo-a1',
          componenteId: 'cmp-demo-1',
          numeroParte: 'NP-DEMO-01',
          componenteNombre: 'Buje cónico de prueba NP-DEMO-01',
          cantidad: 50,
          saldoParaOrden: 50,
        },
      ],
    },
    {
      id: 'ped-demo-b1',
      empresaId: 'emp-demo-b',
      empresaNombre: 'Operaciones Cordillera',
      referencia: 'PED-0127',
      fechaAceptacion: '2026-11-22',
      fechaAprobada: null,
      items: [
        {
          id: 'item-demo-b1',
          componenteId: 'cmp-1092',
          numeroParte: 'NP-1092',
          componenteNombre: 'Eje piñón tratado',
          cantidad: 20,
          saldoParaOrden: 20,
        },
      ],
    },
  ];

  const ordenes: OrdenListadoItem[] = [
    {
      id: 'ord-demo-a1',
      numeroOrden: 'OP-DEMO-A1',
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
      saldo: 50,
      completadas: 0,
      fechaRequerida: '2026-12-14',
      prioridad: 'normal',
      estado: 'pendiente',
      version: 1,
    },
  ];

  const idempotencyStore = new Map<string, { payload: string; data: OrdenListadoItem }>();

  function isEmpresaVisible(empresaId: string): boolean {
    if (!allowedEmpresas) return true;
    return allowedEmpresas.includes(empresaId);
  }

  return {
    async listarReferenciasAceptadas(query) {
      const q = (query ?? '').trim().toLowerCase();
      const filtered = pedidos.filter(
        (p) =>
          isEmpresaVisible(p.empresaId) &&
          p.items.some((it) => it.saldoParaOrden > 0) &&
          (!q || p.referencia.toLowerCase().includes(q)),
      );
      return { ok: true, status: 200, data: filtered };
    },

    async listarOrdenes(filters) {
      const filtered = ordenes.filter((o) => {
        if (!isEmpresaVisible(o.empresaId)) return false;
        if (filters?.estado && o.estado !== filters.estado) return false;
        if (filters?.prioridad && o.prioridad !== filters.prioridad) return false;
        if (filters?.desde && o.fechaRequerida < filters.desde) return false;
        if (filters?.hasta && o.fechaRequerida > filters.hasta) return false;
        return true;
      });
      return {
        ok: true,
        status: 200,
        data: { items: filtered, total: filtered.length },
      };
    },

    async obtenerOrden(ordenId) {
      const found = ordenes.find((o) => o.id === ordenId || o.numeroOrden === ordenId);
      if (!found || !isEmpresaVisible(found.empresaId)) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'La orden solicitada no existe o está fuera de tu alcance.',
        };
      }
      return { ok: true, status: 200, data: { ...found } };
    },

    async crearOrden(input, idempotencyKey) {
      const payloadKey = JSON.stringify(input);
      const prev = idempotencyStore.get(idempotencyKey);
      if (prev) {
        if (prev.payload !== payloadKey) {
          return {
            ok: false,
            status: 409,
            code: 'CLAVE_REUTILIZADA',
            detail: 'La clave de idempotencia ya fue usada con datos distintos.',
          };
        }
        return { ok: true, status: 201, data: { ...prev.data } };
      }

      const ped = pedidos.find((p) => p.id === input.pedidoId);
      if (!ped || !isEmpresaVisible(ped.empresaId)) {
        return {
          ok: false,
          status: 409,
          code: 'PEDIDO_NO_APTO',
          detail: 'La referencia indicada no corresponde a un pedido aceptado autorizado.',
        };
      }

      const item = input.pedidoItemId
        ? ped.items.find((i) => i.id === input.pedidoItemId)
        : ped.items.length === 1
          ? ped.items[0]
          : undefined;

      if (!item || item.componenteId !== input.componenteId) {
        return {
          ok: false,
          status: 409,
          code: 'PEDIDO_NO_APTO',
          detail: 'El componente no coincide con el ítem del pedido aceptado.',
        };
      }

      if (!Number.isInteger(input.cantidad) || input.cantidad <= 0) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'La cantidad debe ser un entero positivo.',
          errors: [{ campo: 'cantidad', mensaje: 'Debe ser mayor a 0.' }],
        };
      }

      if (input.cantidad > item.saldoParaOrden) {
        return {
          ok: false,
          status: 409,
          code: 'SALDO_INSUFICIENTE',
          detail: `La cantidad (${input.cantidad}) supera el saldo disponible (${item.saldoParaOrden}).`,
        };
      }

      item.saldoParaOrden -= input.cantidad;
      const num = 1061 + ordenes.length;
      const created: OrdenListadoItem = {
        id: `ord-sint-${num}`,
        numeroOrden: `OP-${num}`,
        pedidoId: ped.id,
        pedidoItemId: item.id,
        referenciaPedido: ped.referencia,
        empresaId: ped.empresaId,
        empresaNombre: ped.empresaNombre,
        componenteId: item.componenteId,
        numeroParte: item.numeroParte,
        componenteNombre: item.componenteNombre,
        foto: 'buje-bronce',
        cantidad: input.cantidad,
        saldo: input.cantidad,
        completadas: 0,
        fechaRequerida: input.fechaRequerida,
        prioridad: input.prioridad ?? 'normal',
        estado: 'pendiente',
        version: 1,
      };
      ordenes.push(created);
      idempotencyStore.set(idempotencyKey, { payload: payloadKey, data: created });
      return { ok: true, status: 201, data: { ...created } };
    },

    async editarOrden(ordenId, patch) {
      const orden = ordenes.find((o) => o.id === ordenId || o.numeroOrden === ordenId);
      if (!orden || !isEmpresaVisible(orden.empresaId)) {
        return {
          ok: false,
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'La orden no existe o no pertenece a tu ámbito.',
        };
      }
      if (orden.estado !== 'pendiente') {
        return {
          ok: false,
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail: 'Solo se pueden editar órdenes en estado pendiente.',
        };
      }
      if (orden.version !== patch.versionEsperada) {
        return {
          ok: false,
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'La orden fue modificada previamente. Recarga para continuar.',
        };
      }
      if (
        patch.cantidad === undefined &&
        patch.fechaRequerida === undefined &&
        patch.prioridad === undefined
      ) {
        return {
          ok: false,
          status: 422,
          code: 'DATOS_INVALIDOS',
          detail: 'Debes modificar al menos un campo.',
        };
      }

      if (patch.cantidad !== undefined) {
        if (!Number.isInteger(patch.cantidad) || patch.cantidad <= 0) {
          return {
            ok: false,
            status: 422,
            code: 'DATOS_INVALIDOS',
            detail: 'La cantidad debe ser entera positiva.',
          };
        }
        orden.cantidad = patch.cantidad;
        orden.saldo = patch.cantidad;
      }
      if (patch.fechaRequerida !== undefined) orden.fechaRequerida = patch.fechaRequerida;
      if (patch.prioridad !== undefined) orden.prioridad = patch.prioridad;
      orden.version += 1;
      return { ok: true, status: 200, data: { ...orden } };
    },
  };
}

export function createHttpOrdersPort(syntheticFallback?: OrdersPort): OrdersPort {
  return {
    async listarReferenciasAceptadas(query) {
      const qs = query ? `?q=${encodeURIComponent(query)}` : '';
      const res = await fetch(`/api/v1/pedidos-aceptados${qs}`, { cache: 'no-store' });
      if ((res.status === 404 || res.status === 405) && syntheticFallback) {
        return syntheticFallback.listarReferenciasAceptadas(query);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: PedidoAceptadoResumen[];
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudieron cargar las referencias aceptadas.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async listarOrdenes(filters) {
      const params = new URLSearchParams();
      if (filters?.estado) params.set('estado', filters.estado);
      if (filters?.desde) params.set('desde', filters.desde);
      if (filters?.hasta) params.set('hasta', filters.hasta);
      if (filters?.prioridad) params.set('prioridad', filters.prioridad);
      if (filters?.pagina) params.set('pagina', String(filters.pagina));
      if (filters?.limite) params.set('limite', String(filters.limite));
      const res = await fetch(`/api/v1/ordenes?${params.toString()}`, { cache: 'no-store' });
      const body = (await res.json().catch(() => null)) as {
        data?: OrdenListadoItem[];
        meta?: { total: number };
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudieron consultar las órdenes.',
        };
      }
      return {
        ok: true,
        status: res.status,
        data: { items: body.data, total: body.meta?.total ?? body.data.length },
      };
    },

    async obtenerOrden(ordenId) {
      const res = await fetch(`/api/v1/ordenes/${encodeURIComponent(ordenId)}`, { cache: 'no-store' });
      if ((res.status === 404 || res.status === 405) && syntheticFallback) {
        return syntheticFallback.obtenerOrden(ordenId);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: OrdenListadoItem;
        code?: string;
        detail?: string;
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'RECURSO_NO_DISPONIBLE',
          detail: body?.detail ?? 'Orden no disponible.',
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async crearOrden(input, idempotencyKey) {
      const res = await fetch('/api/v1/ordenes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(input),
      });
      if ((res.status === 404 || res.status === 405) && syntheticFallback) {
        return syntheticFallback.crearOrden(input, idempotencyKey);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: OrdenListadoItem;
        code?: string;
        detail?: string;
        errors?: { campo: string; mensaje: string }[];
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo registrar la orden.',
          errors: body?.errors,
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },

    async editarOrden(ordenId, patch) {
      const res = await fetch(`/api/v1/ordenes/${encodeURIComponent(ordenId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if ((res.status === 404 || res.status === 405) && syntheticFallback) {
        return syntheticFallback.editarOrden(ordenId, patch);
      }
      const body = (await res.json().catch(() => null)) as {
        data?: OrdenListadoItem;
        code?: string;
        detail?: string;
        errors?: { campo: string; mensaje: string }[];
      } | null;
      if (!res.ok || !body?.data) {
        return {
          ok: false,
          status: res.status,
          code: body?.code ?? 'ERROR',
          detail: body?.detail ?? 'No se pudo actualizar la orden.',
          errors: body?.errors,
        };
      }
      return { ok: true, status: res.status, data: body.data };
    },
  };
}
