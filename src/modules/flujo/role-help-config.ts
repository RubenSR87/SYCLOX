import {
  HANEX_OPERATIONAL_FLOW,
  HANEX_SUPPORT_FLOW,
  type FlowIconKey,
} from '@/modules/flujo/workflow-config';
import { canOpenInternalPage, type InternalPage } from '@/modules/identidad/workspace-access';

export interface HelpRouteItem {
  id: string;
  nombre: string;
  descripcion: string;
  href: string;
  icono: FlowIconKey;
  paso?: string;
  active: boolean;
}

export interface HelpGlossaryItem {
  etiqueta: string;
  significado: string;
  tono?: 'neutral' | 'accent' | 'good' | 'warning' | 'danger';
}

export interface RoleHelpContext {
  perfilTitulo: string;
  alcanceTexto: string;
  rutaTitulo: string;
  queHacesAqui: string;
  camposClave: string[];
  siguientePaso: string;
  modoSoloLectura: boolean;
  notaSoloLectura?: string;
  tuRecorrido: HelpRouteItem[];
  estados: HelpGlossaryItem[];
  atajos: { tecla: string; accion: string }[];
}

function matchPath(pathname: string, base: string): boolean {
  if (base === '/portal' || base === '/modulos' || base === '/inicio') {
    return pathname === base;
  }
  if (base === '/finanzas') {
    return (
      pathname === '/finanzas' ||
      (pathname.startsWith('/finanzas/') &&
        !pathname.startsWith('/finanzas/personal') &&
        !pathname.startsWith('/finanzas/asistencia') &&
        !pathname.startsWith('/finanzas/pagos-personal'))
    );
  }
  return pathname === base || pathname.startsWith(`${base}/`);
}

function resolveScreenGuide(
  pathname: string,
  mode: 'internal' | 'portal',
  permisos: readonly string[],
): {
  rutaTitulo: string;
  queHacesAqui: string;
  camposClave: string[];
  siguientePaso: string;
  modoSoloLectura: boolean;
  notaSoloLectura?: string;
} {
  const has = (p: string) => permisos.includes(p);

  if (mode === 'portal') {
    if (pathname.startsWith('/portal/solicitudes')) {
      return {
        rutaTitulo: 'Solicitudes de cotización',
        queHacesAqui:
          'Envías requerimientos de fabricación con cantidad, descripción técnica y hasta 5 adjuntos (PDF, PNG o JPEG) visibles solo para tu empresa.',
        camposClave: [
          'Referencia o pieza: código interno con el que ubicarás tu pedido.',
          'Planos o especificaciones: ayuda a Ingeniería y Comercial a cotizar sin retrasos.',
        ],
        siguientePaso:
          'HANEX revisa la solicitud en Comercial (Cesia) y publica la propuesta económica en Cotizaciones.',
        modoSoloLectura: false,
      };
    }
    if (pathname.startsWith('/portal/cotizaciones')) {
      return {
        rutaTitulo: 'Cotizaciones y comprobante PDF',
        queHacesAqui:
          'Comparas la versión publicada de tu propuesta, verificas importes y fechas, y aceptas la oferta para lanzar fabricación.',
        camposClave: [
          'Confirmar aceptación: genera el pedido firme y habilita el seguimiento en taller.',
          'Boleta / Cotización PDF: documento oficial HANEX disponible tras publicación o aceptación.',
        ],
        siguientePaso:
          'Al aceptar una propuesta, Planeamiento (Karen) programa tu pedido en la bandeja de órdenes.',
        modoSoloLectura: false,
      };
    }
    if (pathname.startsWith('/portal/pedidos')) {
      return {
        rutaTitulo: 'Seguimiento de pedidos',
        queHacesAqui:
          'Consultas el avance de fabricación, entregas confirmadas y fechas comprometidas de tus pedidos aceptados.',
        camposClave: [
          'Estado del pedido: muestra si está aceptado, en fabricación o entregado.',
          'Reportar desempeño: desde entregas confirmadas puedes abrir un reporte de posventa.',
        ],
        siguientePaso:
          'Cuando recibas el lote despachado, puedes registrar feedback operativo en Reportes.',
        modoSoloLectura: false,
      };
    }
    if (pathname.startsWith('/portal/reportes')) {
      return {
        rutaTitulo: 'Reportes y desempeño posventa',
        queHacesAqui:
          'Registras observaciones de desempeño en campo sobre entregas completadas de tu empresa.',
        camposClave: [
          'Entrega asociada: solo aparecen pedidos confirmados pertenecientes a tu empresa.',
        ],
        siguientePaso: 'El equipo técnico HANEX revisa la incidencia para mejoras y trazabilidad.',
        modoSoloLectura: false,
      };
    }
    return {
      rutaTitulo: 'Resumen del Portal Cliente',
      queHacesAqui:
        'Vista principal de tu empresa para iniciar solicitudes, revisar ofertas recibidas, seguir pedidos y descargar documentos PDF.',
      camposClave: [
        'Asistente paso a paso: te guía desde la solicitud inicial hasta la aceptación y entrega.',
      ],
      siguientePaso: 'Entra a Mis solicitudes para crear un nuevo requerimiento o revisa Cotizaciones.',
      modoSoloLectura: false,
    };
  }

  if (pathname.startsWith('/comercial')) {
    const canEdit = has('cotizaciones.editar');
    const canDecide = has('cotizaciones.revisar');
    if (pathname.startsWith('/comercial/solicitudes')) {
      return {
        rutaTitulo: 'Solicitudes recibidas',
        queHacesAqui:
          'Revisas requerimientos enviados desde el Portal Cliente, descargas planos adjuntos y decides qué solicitud convertir en cotización.',
        camposClave: [
          'Seleccionar solicitud: abre el detalle y bloquea automáticamente el origen al crear cotización.',
        ],
        siguientePaso: 'Pulsa Crear cotización para iniciar el Paso 3 con los datos del cliente prellenados.',
        modoSoloLectura: !canEdit,
        notaSoloLectura: !canEdit
          ? 'Tu perfil puede revisar solicitudes y adjuntos, pero Comercial (Cesia) o Dirección (Javier) crea el borrador.'
          : undefined,
      };
    }
    if (pathname.startsWith('/comercial/aprobaciones')) {
      return {
        rutaTitulo: 'Bandeja de aprobaciones',
        queHacesAqui:
          'Evalúas cotizaciones enviadas a revisión para aprobarlas, observar correcciones o rechazarlas antes de publicar al cliente.',
        camposClave: [
          'Observación obligatoria: al observar o rechazar se notifica el motivo exacto al equipo comercial.',
        ],
        siguientePaso: 'Una vez aprobada, puede publicarse en el Portal Cliente.',
        modoSoloLectura: !canDecide,
        notaSoloLectura: !canDecide
          ? 'Solo perfiles con permiso de revisión (Javier / Revisor comercial) emiten el dictamen final.'
          : undefined,
      };
    }
    return {
      rutaTitulo: 'Comercial y cotizaciones',
      queHacesAqui:
        'Calculas costos (material, proceso, otros) y margen, gestionas versiones (v1, v2), envías a aprobación y emites la Boleta PDF.',
      camposClave: [
        'Tipo de origen: usa Solicitud recibida si viene del portal o Componente del catálogo para venta directa.',
        'Referencia EMITE: identificador manual opcional para vincular numeración externa.',
      ],
      siguientePaso:
        'Cuando el cliente acepta la propuesta publicada, el pedido aparece disponible para Planeamiento PCP.',
      modoSoloLectura: !canEdit && !canDecide,
      notaSoloLectura:
        !canEdit && !canDecide
          ? 'Estás en consulta comercial; la creación y aprobación corresponden a Comercial y Dirección.'
          : undefined,
    };
  }

  if (pathname.startsWith('/preparacion')) {
    const canEdit = has('produccion.instrucciones.editar');
    const canLink = has('produccion.instrucciones.vincular');
    return {
      rutaTitulo: 'Preparación técnica de taller',
      queHacesAqui:
        'Preparas revisiones documentales del plano vigente por orden, las apruebas y las vinculas a las operaciones programadas.',
      camposClave: [
        'Revisión R1/R2: documenta instrucciones de taller sin alterar el catálogo maestro.',
        'Vincular a operaciones: hace visible el PDF técnico directamente al operario en Planta.',
      ],
      siguientePaso: 'Al aprobar y vincular la revisión, el operario en Planta ve el plano listo.',
      modoSoloLectura: !canEdit && !canLink,
      notaSoloLectura:
        !canEdit && !canLink
          ? 'Puedes consultar revisiones e instrucciones aprobadas; Ingeniería / Preparación gestiona los cambios.'
          : undefined,
    };
  }

  if (pathname.startsWith('/produccion/planta') || pathname.includes('/avances')) {
    const canRegister = has('produccion.avances.crear') || has('produccion.eventos.crear');
    return {
      rutaTitulo: 'Planta, cronómetro y avances',
      queHacesAqui:
        'Ejecutas las operaciones asignadas respetando el orden secuencial: inicias cronómetro, registras piezas procesadas y reportas material consumido.',
      camposClave: [
        'Cronómetro: Iniciar → Pausar → Reanudar; Finalizar solo se habilita cuando el saldo pendiente llega a 0.',
        'Cantidad procesada: descuenta el saldo pendiente de tu operación.',
      ],
      siguientePaso:
        'Al completar las operaciones y finalizar el cronómetro, Calidad inspecciona el lote producido.',
      modoSoloLectura: !canRegister,
      notaSoloLectura: !canRegister
        ? 'Vista de supervisión: el cronómetro y registro de piezas los ejecuta el operario asignado.'
        : undefined,
    };
  }

  if (pathname.startsWith('/produccion/recorrido')) {
    return {
      rutaTitulo: 'Hoja viajera (Recorrido de producción)',
      queHacesAqui:
        'Visualizas en modo solo lectura en qué estación exacta se encuentra la orden y cuántas operaciones completó antes de Calidad y Recepción.',
      camposClave: [
        'Selector superior: cambia entre órdenes reales y casos de referencia.',
      ],
      siguientePaso: 'Sirve como tablero de seguimiento para PCP, Supervisión y Gerencia.',
      modoSoloLectura: true,
    };
  }

  if (pathname.startsWith('/produccion/recepciones') || pathname.includes('/recepcion')) {
    const canReceive = has('produccion.recepciones.crear');
    return {
      rutaTitulo: 'Recepción interna y Guía PDF',
      queHacesAqui:
        'Recibes en almacén/despacho únicamente los lotes marcados como Conformes y liberados por Calidad, y descargas la Guía de Remisión PDF.',
      camposClave: [
        'Lote disponible: los lotes No conformes aparecen bloqueados hasta su regularización.',
      ],
      siguientePaso: 'Con la recepción cerrada y Guía emitida, el pedido queda listo para despacho.',
      modoSoloLectura: !canReceive,
      notaSoloLectura: !canReceive
        ? 'Consulta de recepciones; Logística / Recepción registra ingresos de lotes liberados.'
        : undefined,
    };
  }

  if (pathname.startsWith('/produccion')) {
    const canManage = has('ordenes.crear') || has('ordenes.editar') || has('produccion.programacion.editar');
    return {
      rutaTitulo: 'Planeamiento PCP y programación',
      queHacesAqui:
        'Creas órdenes de fabricación desde pedidos aceptados y programas secuencia, máquina y operario responsable sin solapes horarios.',
      camposClave: [
        'Secuencia 1, 2, 3…: determina el orden estricto que deben respetar los operarios en Planta.',
      ],
      siguientePaso: 'Con la ruta programada, Preparación técnica vincula planos y Planta ejecuta.',
      modoSoloLectura: !canManage,
      notaSoloLectura: !canManage
        ? 'Supervisión de órdenes y programación; PCP (Karen) administra altas y asignaciones.'
        : undefined,
    };
  }

  if (pathname.startsWith('/materiales')) {
    const canManage = has('materiales.consumos.crear') || has('materiales.consumos.ajustar');
    return {
      rutaTitulo: 'Materiales y consumos por orden',
      queHacesAqui:
        'Revisas reportes enviados desde Planta por los operarios (confirmando o descartando) y registras o importas consumos auditados por orden.',
      camposClave: [
        'Reportes de Planta: valida cantidad real consumida sin duplicar registros.',
        'Ajuste auditado: requiere motivo explícito y mantiene historial de trazabilidad.',
      ],
      siguientePaso: 'Los consumos netos alimentan el balance transversal del tablero de Gerencia.',
      modoSoloLectura: !canManage,
      notaSoloLectura: !canManage
        ? 'Consulta de balance de materiales; Logística / Materiales (Elsi) confirma consumos y ajustes.'
        : undefined,
    };
  }

  if (pathname.startsWith('/calidad')) {
    const canInspect = has('calidad.inspecciones.crear') || has('calidad.lotes.liberar');
    return {
      rutaTitulo: 'Calidad, certificados y liberación',
      queHacesAqui:
        'Inspeccionas lotes terminados, adjuntas el certificado PDF de ensayos, actualizas dictamen/regularización y liberas el saldo apto para Recepción.',
      camposClave: [
        'Dictamen Conforme: habilita liberar el lote; Observada o No conforme lo retiene.',
        'Certificado PDF: respaldo documental auditable del lote inspeccionado.',
      ],
      siguientePaso: 'Al liberar el lote conforme, Recepción puede ingresar las unidades y emitir Guía PDF.',
      modoSoloLectura: !canInspect,
      notaSoloLectura: !canInspect
        ? 'Consulta de inspecciones y certificados; Control de Calidad aprueba y libera lotes.'
        : undefined,
    };
  }

  if (pathname.startsWith('/finanzas/personal')) {
    const canManage = has('finanzas.demo.gestionar');
    return {
      rutaTitulo: 'Paso 1 · Personal DEMO',
      queHacesAqui:
        'Administras el padrón ficticio/DEMO de trabajadores con código único, cargo, área, tarifa referencial por hora y estado activo/inactivo.',
      camposClave: [
        'Tarifa por hora (S/): se usa para estimar pagos en el Paso 3.',
        'Desactivar trabajador: conserva íntegro su historial de asistencias y pagos previos.',
      ],
      siguientePaso: 'Avanza al Paso 2 (Asistencia) para conciliar y validar jornadas del personal.',
      modoSoloLectura: !canManage,
      notaSoloLectura: !canManage
        ? 'Supervisión solo lectura (Dirección). Administración y Finanzas (Jhuliana) gestiona altas y tarifas.'
        : undefined,
    };
  }

  if (pathname.startsWith('/finanzas/asistencia')) {
    const canManage = has('finanzas.demo.gestionar');
    return {
      rutaTitulo: 'Paso 2 · Asistencia y conciliación',
      queHacesAqui:
        'Registras marcaciones manuales y validas jornadas incompletas o con marcas duplicadas indicando un motivo auditable.',
      camposClave: [
        'Minutos computables: únicamente las horas validadas suman al cálculo de pago en el Paso 3.',
      ],
      siguientePaso: 'Cuando todas las jornadas del periodo están validadas, pasa al Paso 3 (Pagos al personal).',
      modoSoloLectura: !canManage,
      notaSoloLectura: !canManage
        ? 'Supervisión solo lectura (Dirección). Administración y Finanzas (Jhuliana) valida jornadas.'
        : undefined,
    };
  }

  if (pathname.startsWith('/finanzas/pagos-personal')) {
    const canManage = has('finanzas.demo.gestionar');
    return {
      rutaTitulo: 'Paso 3 · Pagos al personal DEMO',
      queHacesAqui:
        'Calculas remuneraciones estimadas sobre horas validadas × tarifa DEMO, apruebas liquidaciones y registras pagos parciales o totales.',
      camposClave: [
        'Bloqueo por pendientes: no permite aprobar liquidación si el trabajador tiene jornadas sin validar en el periodo.',
      ],
      siguientePaso: 'Con los pagos al personal controlados, continúa al Paso 4 (Finanzas y cuentas).',
      modoSoloLectura: !canManage,
      notaSoloLectura: !canManage
        ? 'Supervisión solo lectura (Dirección). Administración y Finanzas (Jhuliana) aprueba y registra pagos.'
        : undefined,
    };
  }

  if (pathname.startsWith('/finanzas')) {
    const canManage = has('finanzas.demo.gestionar');
    return {
      rutaTitulo: 'Paso 4 · Finanzas (Cobros y Proveedores)',
      queHacesAqui:
        'Llevas el control independiente de cuentas por cobrar a clientes y cuentas por pagar a proveedores, registrando movimientos y marcando liquidación.',
      camposClave: [
        'Separación operativa: los haberes del personal se calculan en el Paso 3, aquí gestionas facturas/documentos comerciales.',
      ],
      siguientePaso: 'Cada movimiento tiene su ficha de detalle con historial auditable de estados.',
      modoSoloLectura: !canManage,
      notaSoloLectura: !canManage
        ? 'Supervisión solo lectura (Dirección). Administración y Finanzas (Jhuliana) registra cobros y pagos.'
        : undefined,
    };
  }

  if (pathname.startsWith('/catalogo')) {
    const canEdit = has('catalogo.crear') || has('catalogo.editar');
    return {
      rutaTitulo: 'Catálogo e Ingeniería de componentes',
      queHacesAqui:
        'Consultas especificaciones de componentes normalizados y accedes a sus planos maestros vigentes.',
      camposClave: [
        'Plano PDF vigente: se toma como base al crear nuevas órdenes de fabricación.',
      ],
      siguientePaso: 'Desde Planeamiento o Comercial puede vincularse un componente del catálogo.',
      modoSoloLectura: !canEdit,
      notaSoloLectura: !canEdit
        ? 'Consulta técnica de componentes; Ingeniería administra ediciones del catálogo maestro.'
        : undefined,
    };
  }

  if (pathname.startsWith('/inicio')) {
    return {
      rutaTitulo: 'Tablero ejecutivo de Gerencia',
      queHacesAqui:
        'Consolidado en tiempo real de avance por orden, saldo pendiente, materiales consumidos y eficiencia por turno.',
      camposClave: [
        'Balance transversal: compara piezas objetivo vs procesadas, inspeccionadas y recibidas.',
      ],
      siguientePaso: 'Usa los enlaces de cada orden para profundizar en Calidad, Materiales o Finanzas.',
      modoSoloLectura: true,
    };
  }

  if (pathname.startsWith('/administracion')) {
    return {
      rutaTitulo: 'Administración de identidad y permisos',
      queHacesAqui:
        'Gestionas las cuentas internas y de clientes, sus roles activos y empresas autorizadas.',
      camposClave: [
        'Habilitación y rol: define exactamente qué módulos y botones ve cada perfil.',
      ],
      siguientePaso: 'Los cambios de permiso se reflejan en el menú y centro de módulos al instante.',
      modoSoloLectura: !has('identidad.roles.editar'),
    };
  }

  return {
    rutaTitulo: 'Centro de módulos HANEX',
    queHacesAqui:
      'Punto de partida filtrado automáticamente según tus permisos: solo ves las etapas y herramientas asignadas a tu perfil.',
    camposClave: [
      'Tarjetas de etapa: siguen el orden real del flujo operativo y administrativo.',
    ],
    siguientePaso: 'Elige tu módulo principal arriba para empezar a trabajar.',
    modoSoloLectura: false,
  };
}

export function resolveRoleHelpContext({
  pathname,
  mode,
  permisos,
  actorNombre,
  empresaNombre,
}: {
  pathname: string;
  mode: 'internal' | 'portal';
  permisos: readonly string[];
  actorNombre: string;
  empresaNombre?: string | null;
}): RoleHelpContext {
  const screen = resolveScreenGuide(pathname, mode, permisos);

  const tuRecorrido: HelpRouteItem[] =
    mode === 'portal'
      ? [
          {
            id: 'portal-inicio',
            paso: 'Inicio',
            nombre: 'Resumen del portal',
            descripcion: 'Estado general de tu empresa y accesos rápidos.',
            href: '/portal',
            icono: 'layout-grid',
            active: pathname === '/portal',
          },
          {
            id: 'portal-sol',
            paso: '01',
            nombre: 'Mis solicitudes',
            descripcion: 'Enviar requerimientos y planos PDF.',
            href: '/portal/solicitudes',
            icono: 'clipboard',
            active: matchPath(pathname, '/portal/solicitudes'),
          },
          {
            id: 'portal-cot',
            paso: '02',
            nombre: 'Cotizaciones',
            descripcion: 'Revisar ofertas publicadas, aceptar y descargar Boleta PDF.',
            href: '/portal/cotizaciones',
            icono: 'file-text',
            active: matchPath(pathname, '/portal/cotizaciones'),
          },
          {
            id: 'portal-ped',
            paso: '03',
            nombre: 'Mis pedidos',
            descripcion: 'Seguimiento de fabricación y fechas aprobadas.',
            href: '/portal/pedidos',
            icono: 'truck',
            active: matchPath(pathname, '/portal/pedidos'),
          },
          {
            id: 'portal-rep',
            paso: '04',
            nombre: 'Reportes posventa',
            descripcion: 'Evaluación en campo de entregas completadas.',
            href: '/portal/reportes',
            icono: 'wrench',
            active: matchPath(pathname, '/portal/reportes'),
          },
        ]
      : [
          ...HANEX_OPERATIONAL_FLOW.map((entry, idx) => ({
            entry,
            paso: String(idx + 1).padStart(2, '0'),
          })),
          ...HANEX_SUPPORT_FLOW.map((entry) => ({
            entry,
            paso: undefined,
          })),
        ]
          .filter(({ entry }) => canOpenInternalPage(entry.ruta as InternalPage, permisos))
          .map(({ entry, paso }) => ({
            id: entry.id,
            paso,
            nombre: entry.nombre,
            descripcion: entry.descripcion,
            href: entry.ruta,
            icono: entry.icono,
            active: matchPath(pathname, entry.ruta),
          }));

  const isFinanceArea =
    pathname.startsWith('/finanzas') ||
    (permisos.includes('finanzas.demo.leer') && !permisos.includes('ordenes.leer'));

  const estados: HelpGlossaryItem[] =
    mode === 'portal'
      ? [
          { etiqueta: 'Recibida', significado: 'HANEX ya recibió tu solicitud y está asignada a Comercial.', tono: 'neutral' },
          { etiqueta: 'Oferta publicada', significado: 'Tienes una propuesta lista para revisar y aceptar.', tono: 'good' },
          { etiqueta: 'En fabricación', significado: 'Tu pedido ya cuenta con orden en taller.', tono: 'accent' },
          { etiqueta: 'Entregado', significado: 'Despacho completado; habilita reportes de desempeño.', tono: 'good' },
        ]
      : isFinanceArea
        ? [
            { etiqueta: 'Validado', significado: 'Jornada conciliada con horas computables para el Paso 3.', tono: 'good' },
            { etiqueta: 'Incompleto', significado: 'Falta entrada o salida; bloquea aprobación de pago hasta validar.', tono: 'danger' },
            { etiqueta: 'Pendiente de revisión', significado: 'Hay marcas duplicadas o sin confirmar antes de liquidar.', tono: 'warning' },
            { etiqueta: 'Registrado / Pagado', significado: 'Movimiento conciliado en Finanzas o nómina DEMO.', tono: 'good' },
          ]
        : [
            { etiqueta: 'Programada / En producción', significado: 'Orden con ruta asignada y operaciones ejecutándose en Planta.', tono: 'accent' },
            { etiqueta: 'Pendiente de calidad', significado: 'Planta completó operaciones; espera inspección de lote.', tono: 'warning' },
            { etiqueta: 'Conforme / Liberada', significado: 'Lote aprobado con certificado listo para Recepción y Guía PDF.', tono: 'good' },
            { etiqueta: 'Observada / No conforme', significado: 'Requiere regularización antes de ingresar a despacho.', tono: 'danger' },
          ];

  return {
    perfilTitulo: mode === 'portal' ? empresaNombre ?? 'Portal Cliente' : actorNombre,
    alcanceTexto:
      mode === 'portal'
        ? `Sesión externa · ${actorNombre}`
        : `${tuRecorrido.length} módulo${tuRecorrido.length === 1 ? '' : 's'} habilitado${tuRecorrido.length === 1 ? '' : 's'} para tu perfil`,
    ...screen,
    tuRecorrido,
    estados,
    atajos: [
      { tecla: '?', accion: 'Abrir o cerrar esta guía contextual' },
      { tecla: 'Esc', accion: 'Cerrar guía, menús o ayuda de campo' },
      { tecla: 'Enter', accion: 'Avanzar al siguiente paso en asistentes multipaso' },
    ],
  };
}
