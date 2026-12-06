import { canOpenInternalPage, type InternalPage } from '@/modules/identidad/workspace-access';
import type { EstadoOrden } from '@/server/db/types';

export type FlowIconKey =
  | 'layout-grid'
  | 'gauge'
  | 'boxes'
  | 'file-text'
  | 'calendar'
  | 'factory'
  | 'package'
  | 'shield'
  | 'truck'
  | 'wrench'
  | 'list-checks'
  | 'flask'
  | 'clipboard';

export type FlowStepStatus = 'completed' | 'current' | 'upcoming';

export interface FlowStepItem {
  id: string;
  label: string;
  shortLabel?: string;
  description?: string;
  href?: string;
  icon: FlowIconKey;
  status: FlowStepStatus;
  badge?: string;
  locked?: boolean;
}

export interface ModuleFlowEntry {
  id: string;
  nombre: string;
  corto: string;
  descripcion: string;
  ruta: InternalPage;
  icono: FlowIconKey;
}

/**
 * Fuente única de verdad del flujo operativo HANEX.
 * Para añadir, quitar o reordenar etapas basta editar este arreglo:
 * el Sidebar, Centro de Módulos y Stepper se adaptan automáticamente.
 */
export const HANEX_OPERATIONAL_FLOW: readonly ModuleFlowEntry[] = [
  {
    id: 'comercial',
    nombre: 'Comercial y PDF',
    corto: 'Comercial',
    descripcion: 'Solicitudes, cotizaciones, aprobación y Boleta / Cotización PDF.',
    ruta: '/comercial',
    icono: 'file-text',
  },
  {
    id: 'planeamiento',
    nombre: 'Planeamiento PCP',
    corto: 'Planeamiento',
    descripcion: 'Órdenes de fabricación y programación de máquinas y operarios.',
    ruta: '/produccion',
    icono: 'calendar',
  },
  {
    id: 'preparacion',
    nombre: 'Preparación técnica',
    corto: 'Preparación',
    descripcion: 'Revisiones documentales e instrucciones fijas por operación.',
    ruta: '/preparacion',
    icono: 'clipboard',
  },
  {
    id: 'planta',
    nombre: 'Planta y avances',
    corto: 'Planta',
    descripcion: 'Operaciones asignadas, plano vigente, cronómetro y piezas.',
    ruta: '/produccion/planta',
    icono: 'factory',
  },
  {
    id: 'materiales',
    nombre: 'Materiales',
    corto: 'Materiales',
    descripcion: 'Consumos por unidad, ajustes auditados y balance por orden.',
    ruta: '/materiales',
    icono: 'package',
  },
  {
    id: 'calidad',
    nombre: 'Calidad y lotes',
    corto: 'Calidad',
    descripcion: 'Inspección por lote, certificado PDF, regularización y liberación.',
    ruta: '/calidad',
    icono: 'shield',
  },
  {
    id: 'recepcion',
    nombre: 'Recepción y Guía PDF',
    corto: 'Recepción',
    descripcion: 'Recepción interna de lotes conformes y Guía de Remisión PDF.',
    ruta: '/produccion/recepciones',
    icono: 'truck',
  },
  {
    id: 'posventa',
    nombre: 'Posventa',
    corto: 'Posventa',
    descripcion: 'Reportes de desempeño y evaluaciones posteriores al despacho.',
    ruta: '/posventa',
    icono: 'wrench',
  },
  {
    id: 'personal',
    nombre: 'Personal',
    corto: 'Personal',
    descripcion: 'Trabajadores DEMO, cargo, área, tarifa por hora y estado.',
    ruta: '/finanzas/personal',
    icono: 'clipboard',
  },
  {
    id: 'asistencia',
    nombre: 'Asistencia',
    corto: 'Asistencia',
    descripcion: 'Marcaciones, correcciones, duplicados y validación de horas.',
    ruta: '/finanzas/asistencia',
    icono: 'list-checks',
  },
  {
    id: 'pagos',
    nombre: 'Pagos al personal',
    corto: 'Pagos personal',
    descripcion: 'Cálculo por horas validadas, aprobación y pagos parciales DEMO.',
    ruta: '/finanzas/pagos-personal',
    icono: 'gauge',
  },
  {
    id: 'finanzas',
    nombre: 'Finanzas y cobros',
    corto: 'Finanzas',
    descripcion: 'Cuentas por cobrar y por pagar a proveedores con trazabilidad.',
    ruta: '/finanzas',
    icono: 'file-text',
  },
];

/**
 * Herramientas transversales de gerencia, ingeniería, trazabilidad sintética y cuentas.
 */
export const HANEX_SUPPORT_FLOW: readonly ModuleFlowEntry[] = [
  {
    id: 'inicio',
    nombre: 'Gerencia · HU19',
    corto: 'Inicio',
    descripcion: 'Tablero ejecutivo, métricas por turno y balance transversal.',
    ruta: '/inicio',
    icono: 'gauge',
  },
  {
    id: 'catalogo',
    nombre: 'Catálogo e Ingeniería',
    corto: 'Catálogo',
    descripcion: 'Componentes, dimensiones, tolerancias, planos e historial.',
    ruta: '/catalogo',
    icono: 'boxes',
  },
  {
    id: 'recorrido',
    nombre: 'Recorrido de producción',
    corto: 'Recorrido',
    descripcion: 'Seguimiento paso a paso de órdenes reales y caso de referencia.',
    ruta: '/produccion/recorrido',
    icono: 'flask',
  },
  {
    id: 'administracion',
    nombre: 'Administración',
    corto: 'Administración',
    descripcion: 'Cuentas internas delegables, perfiles y auditoría de roles.',
    ruta: '/administracion',
    icono: 'list-checks',
  },
];

export type OrderFlowStepId =
  | 'orden'
  | 'programacion'
  | 'avances'
  | 'materiales'
  | 'calidad'
  | 'recepcion';

const ORDER_STATE_RANK: Record<EstadoOrden, number> = {
  pendiente: 0,
  programada: 1,
  en_produccion: 2,
  pendiente_calidad: 4,
  entregada: 6,
};

export function buildOrderFlowSteps({
  numeroOrden,
  estadoOrden,
  activeStepId,
  permisos,
  calidadLiberada = false,
  recepcionCompletada = false,
}: {
  numeroOrden: string;
  estadoOrden?: EstadoOrden;
  activeStepId: OrderFlowStepId;
  permisos: readonly string[];
  calidadLiberada?: boolean;
  recepcionCompletada?: boolean;
}): {
  steps: FlowStepItem[];
  previous: FlowStepItem | null;
  next: FlowStepItem | null;
} {
  const encoded = encodeURIComponent(numeroOrden);
  const rawSteps: {
    id: OrderFlowStepId;
    label: string;
    shortLabel: string;
    description: string;
    href: string;
    requiredRoute: InternalPage;
    icon: FlowIconKey;
    orderRank: number;
  }[] = [
    {
      id: 'orden',
      label: 'Orden y ficha',
      shortLabel: 'Orden',
      description: 'Resumen, saldo y referencias',
      href: `/produccion/${encoded}`,
      requiredRoute: '/produccion',
      icon: 'clipboard',
      orderRank: 0,
    },
    {
      id: 'programacion',
      label: 'Programación PCP',
      shortLabel: 'Programar',
      description: 'Máquinas, operarios y turnos',
      href: `/produccion/${encoded}/programacion`,
      requiredRoute: '/produccion/[orden]/programacion',
      icon: 'calendar',
      orderRank: 1,
    },
    {
      id: 'avances',
      label: 'Planta y avances',
      shortLabel: 'Avances',
      description: 'Cronómetro y piezas procesadas',
      href: `/produccion/${encoded}/avances`,
      requiredRoute: '/produccion/[orden]/avances',
      icon: 'factory',
      orderRank: 2,
    },
    {
      id: 'materiales',
      label: 'Materiales',
      shortLabel: 'Materiales',
      description: 'Consumos por orden',
      href: `/materiales/${encoded}`,
      requiredRoute: '/materiales',
      icon: 'package',
      orderRank: 2,
    },
    {
      id: 'calidad',
      label: 'Calidad',
      shortLabel: 'Calidad',
      description: 'Inspección, cert. y liberación',
      href: `/calidad/${encoded}`,
      requiredRoute: '/calidad',
      icon: 'shield',
      orderRank: 4,
    },
    {
      id: 'recepcion',
      label: 'Recepción y Guía',
      shortLabel: 'Recepción',
      description: 'Ingreso interno y Guía PDF',
      href: `/produccion/${encoded}/recepcion`,
      requiredRoute: '/produccion/[orden]/recepcion',
      icon: 'truck',
      orderRank: 5,
    },
  ];

  const visible = rawSteps.filter((step) => canOpenInternalPage(step.requiredRoute, permisos));
  const activeIdx = visible.findIndex((s) => s.id === activeStepId);
  const stateRank = estadoOrden ? ORDER_STATE_RANK[estadoOrden] : 0;

  const steps: FlowStepItem[] = visible.map((step, idx) => {
    let status: FlowStepStatus = 'upcoming';
    if (step.id === activeStepId) {
      status = 'current';
    } else if (
      (activeIdx !== -1 && idx < activeIdx) ||
      estadoOrden === 'entregada' ||
      step.orderRank < stateRank ||
      (step.id === 'calidad' && calidadLiberada) ||
      (step.id === 'recepcion' && recepcionCompletada)
    ) {
      status = 'completed';
    }
    const badge =
      step.id === 'calidad' && calidadLiberada
        ? 'Liberada'
        : step.id === 'recepcion' && estadoOrden === 'entregada'
          ? 'Entregada'
          : step.id === 'recepcion' && recepcionCompletada
            ? 'Recibida'
            : undefined;
    return {
      id: step.id,
      label: step.label,
      shortLabel: step.shortLabel,
      description: step.description,
      href: step.href,
      icon: step.icon,
      badge,
      status,
    };
  });

  const previous = activeIdx > 0 ? steps[activeIdx - 1] : null;
  const next = activeIdx >= 0 && activeIdx < steps.length - 1 ? steps[activeIdx + 1] : null;
  return { steps, previous, next };
}

export function buildPlantMiniSteps({
  numeroOrden,
  operacionId,
  activeStepId,
}: {
  numeroOrden?: string;
  operacionId?: string;
  activeStepId: 'asignacion' | 'ejecucion';
}): FlowStepItem[] {
  const execHref =
    numeroOrden && operacionId
      ? `/produccion/${encodeURIComponent(numeroOrden)}/avances?operacion=${encodeURIComponent(operacionId)}`
      : numeroOrden
        ? `/produccion/${encodeURIComponent(numeroOrden)}/avances`
        : undefined;

  return [
    {
      id: 'asignacion',
      label: '1. Operación asignada',
      shortLabel: 'Asignación',
      description: 'Prioridad, máquina y plano',
      href: '/produccion/planta',
      icon: 'factory',
      status: activeStepId === 'asignacion' ? 'current' : 'completed',
    },
    {
      id: 'ejecucion',
      label: '2. Reloj y piezas',
      shortLabel: 'Cronómetro',
      description: 'Iniciar, procesar y finalizar',
      href: execHref,
      icon: 'clipboard',
      status: activeStepId === 'ejecucion' ? 'current' : 'upcoming',
    },
  ];
}

export function buildOperationalStageFlow({
  activeStageId,
  permisos,
}: {
  activeStageId: string;
  permisos: readonly string[];
}): {
  steps: FlowStepItem[];
  previous: FlowStepItem | null;
  next: FlowStepItem | null;
} {
  const visible = HANEX_OPERATIONAL_FLOW.filter((entry) =>
    canOpenInternalPage(entry.ruta, permisos),
  );
  const currentIdx = visible.findIndex((entry) => entry.id === activeStageId);

  const steps: FlowStepItem[] = visible.map((entry, idx) => ({
    id: entry.id,
    label: entry.nombre,
    shortLabel: entry.corto,
    description: entry.descripcion,
    href: entry.ruta,
    icon: entry.icono,
    status:
      entry.id === activeStageId
        ? 'current'
        : currentIdx !== -1 && idx < currentIdx
          ? 'completed'
          : 'upcoming',
  }));

  const previous = currentIdx > 0 ? steps[currentIdx - 1] : null;
  const next =
    currentIdx >= 0 && currentIdx < steps.length - 1 ? steps[currentIdx + 1] : null;
  return { steps, previous, next };
}

export function buildCommercialFlowSteps({
  activeStepId,
  permisos,
  cotizacionCodigo,
  solicitudId,
  solicitudCodigo,
  requireSolicitudForNext = false,
}: {
  activeStepId: 'bandeja' | 'solicitudes' | 'cotizaciones' | 'aprobaciones';
  permisos: readonly string[];
  cotizacionCodigo?: string;
  solicitudId?: string;
  solicitudCodigo?: string;
  requireSolicitudForNext?: boolean;
}): {
  steps: FlowStepItem[];
  previous: FlowStepItem | null;
  next: FlowStepItem | null;
  nextDisabledReason?: string;
} {
  const lockedQuotes = activeStepId === 'solicitudes' && requireSolicitudForNext && !solicitudId;
  const quotesHref = cotizacionCodigo
    ? `/comercial/cotizaciones/${encodeURIComponent(cotizacionCodigo)}`
    : solicitudId
      ? `/comercial/cotizaciones?solicitud=${encodeURIComponent(solicitudId)}`
      : '/comercial/cotizaciones';
  const solicitudesHref = solicitudId
    ? `/comercial/solicitudes/${encodeURIComponent(solicitudId)}`
    : '/comercial/solicitudes';

  const entries: {
    id: 'bandeja' | 'solicitudes' | 'cotizaciones' | 'aprobaciones';
    label: string;
    shortLabel: string;
    description: string;
    href?: string;
    route: InternalPage;
    icon: FlowIconKey;
    locked?: boolean;
  }[] = [
    {
      id: 'bandeja',
      label: 'Resumen comercial',
      shortLabel: 'Inicio',
      description: 'Vista de trabajo comercial',
      href: '/comercial',
      route: '/comercial',
      icon: 'layout-grid',
    },
    {
      id: 'solicitudes',
      label: solicitudCodigo ? `Solicitud ${solicitudCodigo}` : 'Solicitudes',
      shortLabel: solicitudCodigo ?? 'Solicitudes',
      description: 'Requerimientos de clientes',
      href: solicitudesHref,
      route: '/comercial/solicitudes',
      icon: 'clipboard',
    },
    {
      id: 'cotizaciones',
      label: cotizacionCodigo
        ? `Cotización ${cotizacionCodigo}`
        : solicitudCodigo
          ? `Cotizaciones de ${solicitudCodigo}`
          : 'Cotizaciones y PDF',
      shortLabel: solicitudCodigo && !cotizacionCodigo ? `Cotizaciones ${solicitudCodigo}` : 'Cotizar + PDF',
      description: lockedQuotes ? 'Selecciona primero una solicitud' : 'Costos, versiones y Boleta PDF',
      href: lockedQuotes ? undefined : quotesHref,
      route: '/comercial/cotizaciones',
      icon: 'file-text',
      locked: lockedQuotes,
    },
    {
      id: 'aprobaciones',
      label: 'Aprobaciones',
      shortLabel: 'Aprobar',
      description: 'Decisión y publicación al portal',
      href: '/comercial/aprobaciones',
      route: '/comercial/aprobaciones',
      icon: 'shield',
    },
  ];

  const visible = entries.filter((item) => canOpenInternalPage(item.route, permisos));
  const currentIdx = visible.findIndex((item) => item.id === activeStepId);

  const steps: FlowStepItem[] = visible.map((item, idx) => ({
    id: item.id,
    label: item.label,
    shortLabel: item.shortLabel,
    description: item.description,
    href: item.href,
    icon: item.icon,
    locked: item.locked,
    status:
      item.id === activeStepId
        ? 'current'
        : currentIdx !== -1 && idx < currentIdx
          ? 'completed'
          : 'upcoming',
  }));

  const operationalAfterComercial = buildOperationalStageFlow({
    activeStageId: 'comercial',
    permisos,
  });

  let previous: FlowStepItem | null = currentIdx > 0 ? steps[currentIdx - 1] : null;
  if (activeStepId === 'cotizaciones' && cotizacionCodigo && solicitudId) {
    previous = {
      id: 'cotizaciones-solicitud',
      label: solicitudCodigo ? `Cotizaciones de ${solicitudCodigo}` : 'Cotizaciones de la solicitud',
      shortLabel: solicitudCodigo ? `Cotizaciones ${solicitudCodigo}` : 'Cotizaciones',
      href: `/comercial/cotizaciones?solicitud=${encodeURIComponent(solicitudId)}`,
      icon: 'file-text',
      status: 'completed',
    };
  }

  const next =
    currentIdx >= 0 && currentIdx < steps.length - 1
      ? steps[currentIdx + 1]
      : operationalAfterComercial.next;

  const nextDisabledReason = lockedQuotes
    ? 'Selecciona una solicitud de la lista para avanzar al Paso 3 (Cotizaciones).'
    : undefined;

  return { steps, previous, next, nextDisabledReason };
}

export function buildPortalClientFlowSteps({
  activeStepId,
  totales,
}: {
  activeStepId: 'inicio' | 'solicitudes' | 'cotizaciones' | 'pedidos' | 'reportes';
  totales?: { solicitudes?: number; cotizaciones?: number; pedidos?: number };
}): FlowStepItem[] {
  const entries: {
    id: 'solicitudes' | 'cotizaciones' | 'pedidos' | 'reportes';
    label: string;
    shortLabel: string;
    description: string;
    href: string;
    icon: FlowIconKey;
    badge?: string;
  }[] = [
    {
      id: 'solicitudes',
      label: '1. Solicitar',
      shortLabel: 'Solicitar',
      description: 'Enviar requerimiento o plano',
      href: '/portal/solicitudes',
      icon: 'clipboard',
      badge: totales?.solicitudes !== undefined ? `${totales.solicitudes}` : undefined,
    },
    {
      id: 'cotizaciones',
      label: '2. Oferta y Boleta PDF',
      shortLabel: 'Cotizaciones',
      description: 'Revisar precios y comprobante',
      href: '/portal/cotizaciones',
      icon: 'file-text',
      badge: totales?.cotizaciones !== undefined ? `${totales.cotizaciones}` : undefined,
    },
    {
      id: 'pedidos',
      label: '3. Seguimiento',
      shortLabel: 'Pedidos',
      description: 'Fabricación y entregas',
      href: '/portal/pedidos',
      icon: 'truck',
      badge: totales?.pedidos !== undefined ? `${totales.pedidos}` : undefined,
    },
    {
      id: 'reportes',
      label: '4. Desempeño',
      shortLabel: 'Posventa',
      description: 'Reportes en operación',
      href: '/portal/reportes',
      icon: 'wrench',
    },
  ];

  const activeIdx = entries.findIndex((item) => item.id === activeStepId);
  return entries.map((item, idx) => ({
    id: item.id,
    label: item.label,
    shortLabel: item.shortLabel,
    description: item.description,
    href: item.href,
    icon: item.icon,
    badge: item.badge,
    status:
      item.id === activeStepId
        ? 'current'
        : activeIdx !== -1 && idx < activeIdx
          ? 'completed'
          : 'upcoming',
  }));
}

export function buildPortalClientFlowNav({
  activeStepId,
  totales,
}: {
  activeStepId: 'inicio' | 'solicitudes' | 'cotizaciones' | 'pedidos' | 'reportes';
  totales?: { solicitudes?: number; cotizaciones?: number; pedidos?: number };
}): {
  steps: FlowStepItem[];
  previous: FlowStepItem | null;
  next: FlowStepItem | null;
} {
  const steps = buildPortalClientFlowSteps({ activeStepId, totales });
  const activeIdx = steps.findIndex((s) => s.id === activeStepId);
  return {
    steps,
    previous: activeIdx > 0 ? steps[activeIdx - 1] : null,
    next: activeIdx >= 0 && activeIdx < steps.length - 1 ? steps[activeIdx + 1] : null,
  };
}

export function buildFinanceFlowSteps({
  activeStepId,
  permisos,
  movimientoDoc,
}: {
  activeStepId: 'personal' | 'asistencia' | 'pagos' | 'finanzas';
  permisos: readonly string[];
  movimientoDoc?: string;
}): {
  steps: FlowStepItem[];
  previous: FlowStepItem | null;
  next: FlowStepItem | null;
} {
  const rawSteps: {
    id: 'personal' | 'asistencia' | 'pagos' | 'finanzas';
    label: string;
    shortLabel: string;
    description: string;
    href: string;
    route: InternalPage;
    icon: FlowIconKey;
  }[] = [
    {
      id: 'personal',
      label: 'Personal DEMO',
      shortLabel: 'Personal',
      description: 'Altas, cargos, tarifas y estado',
      href: '/finanzas/personal',
      route: '/finanzas/personal',
      icon: 'clipboard',
    },
    {
      id: 'asistencia',
      label: 'Asistencia y marcaciones',
      shortLabel: 'Asistencia',
      description: 'Corrección, duplicados y validación',
      href: '/finanzas/asistencia',
      route: '/finanzas/asistencia',
      icon: 'list-checks',
    },
    {
      id: 'pagos',
      label: 'Pagos al personal',
      shortLabel: 'Pagos personal',
      description: 'Cálculo, aprobación y pagos DEMO',
      href: '/finanzas/pagos-personal',
      route: '/finanzas/pagos-personal',
      icon: 'gauge',
    },
    {
      id: 'finanzas',
      label: movimientoDoc ? `Finanzas (${movimientoDoc})` : 'Finanzas (Cobros / Pagos)',
      shortLabel: 'Finanzas',
      description: 'Cuentas por cobrar y proveedores',
      href: '/finanzas',
      route: '/finanzas',
      icon: 'file-text',
    },
  ];

  const visible = rawSteps.filter((step) => canOpenInternalPage(step.route, permisos));
  const currentIdx = visible.findIndex((step) => step.id === activeStepId);

  const steps: FlowStepItem[] = visible.map((step, idx) => ({
    id: step.id,
    label: step.label,
    shortLabel: step.shortLabel,
    description: step.description,
    href: step.href,
    icon: step.icon,
    status:
      step.id === activeStepId
        ? 'current'
        : currentIdx !== -1 && idx < currentIdx
          ? 'completed'
          : 'upcoming',
  }));

  const previous = currentIdx > 0 ? steps[currentIdx - 1] : null;
  const next = currentIdx >= 0 && currentIdx < steps.length - 1 ? steps[currentIdx + 1] : null;
  return { steps, previous, next };
}
