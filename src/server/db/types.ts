export type Ambito = 'interno' | 'cliente';

export type PermisoCodigo =
  | 'catalogo.leer'
  | 'catalogo.crear'
  | 'catalogo.editar'
  | 'catalogo.planos.leer'
  | 'catalogo.planos.editar'
  | 'ordenes.leer'
  | 'ordenes.asignadas.leer'
  | 'catalogo.planos.asignados.leer'
  | 'ordenes.crear'
  | 'ordenes.editar'
  | 'ordenes.entregar'
  | 'pedidos.registrar'
  | 'cotizaciones.leer'
  | 'cotizaciones.editar'
  | 'cotizaciones.enviar_revision'
  | 'cotizaciones.revisar'
  | 'cotizaciones.decidir'
  | 'cotizaciones.publicar'
  | 'produccion.programacion.leer'
  | 'produccion.programar'
  | 'produccion.programar.conflicto'
  | 'produccion.asignaciones.leer'
  | 'produccion.avances.leer'
  | 'produccion.avances.crear'
  | 'produccion.avances.ajustar'
  | 'produccion.eventos.crear'
  | 'produccion.recepciones.leer'
  | 'produccion.recepciones.crear'
  | 'produccion.resumen.leer'
  | 'calidad.inspecciones.leer'
  | 'calidad.inspecciones.crear'
  | 'calidad.certificados.leer'
  | 'calidad.certificados.editar'
  | 'calidad.regularizar'
  | 'calidad.liberar'
  | 'trazabilidad.leer'
  | 'identidad.roles.administrar'
  | 'identidad.usuarios.leer'
  | 'finanzas.demo.leer'
  | 'finanzas.demo.administrar'
  | 'asistencia.demo.revisar'
  | 'materiales.importar'
  | 'produccion.instrucciones.leer'
  | 'produccion.instrucciones.editar'
  | 'produccion.instrucciones.vincular'
  | 'produccion.supervision.leer'
  | 'materiales.consumos.leer'
  | 'materiales.consumos.crear'
  | 'materiales.consumos.ajustar'
  | 'comercial.solicitudes.leer'
  | 'comercial.solicitudes.crear'
  | 'posventa.reportes.leer'
  | 'posventa.reportes.crear'
  | 'posventa.reportes.vincular'
  | 'posventa.evaluaciones.leer'
  | 'posventa.evaluaciones.crear'
  | 'portal.solicitudes.leer'
  | 'portal.solicitudes.crear'
  | 'portal.cotizaciones.leer'
  | 'portal.pedidos.leer'
  | 'portal.reportes.leer'
  | 'portal.reportes.crear';

export type PerfilCodigo =
  | 'admin_interno'
  | 'propietario'
  | 'materiales_consulta'
  | 'comercial_consulta'
  | 'direccion'
  | 'planeamiento_pcp'
  | 'preparacion_tecnica'
  | 'calidad'
  | 'materiales_logistica'
  | 'comercial'
  | 'administracion'
  | 'consulta_tecnica_sin_planos'
  | 'operario_planta'
  | 'revisor_comercial'
  | 'cliente_portal';

export interface EmpresaRecord {
  id: string;
  nombre: string;
  ruc: string;
  activa: boolean;
}

export interface UsuarioRecord {
  id: string;
  email: string;
  nombre: string;
  passwordHash: string;
  ambito: Ambito;
  perfil: PerfilCodigo;
  perfilesAdicionales?: PerfilCodigo[];
  versionRoles?: number;
  permisosExtra: PermisoCodigo[];
  permisosDenegados: PermisoCodigo[];
  empresasPermitidas: string[] | null; // null sin alcance global explícito no concede empresas
  alcanceGlobal?: boolean;
  habilitado: boolean;
  creadoEn: string;
}

export interface MembresiaClienteRecord {
  id: string;
  usuarioId: string;
  empresaId: string;
  activa: boolean;
  creadaEn: string;
}

export interface SesionRecord {
  id: string;
  tokenHash: string;
  usuarioId: string;
  empresaActivaId: string | null;
  creadaEn: string;
  expiraEn: string;
  revocadaEn: string | null;
}

export interface SolicitudRecuperacionRecord {
  id: string;
  email: string;
  usuarioId: string | null;
  canal: 'registro_local';
  creadaEn: string;
}

export type TipoRecursoArchivo =
  | 'plano_componente'
  | 'certificado_calidad'
  | 'solicitud_adjunto'
  | 'reporte_adjunto';

export interface ArchivoPrivadoRecord {
  id: string;
  claveAlmacenamiento: string;
  nombreSeguro: string;
  tipoMime: string;
  bytes: number;
  sha256: string;
  creadoPor: string;
  creadoEn: string;
}

export interface VinculoArchivoRecord {
  id: string;
  archivoId: string;
  tipoRecurso: TipoRecursoArchivo;
  recursoId: string;
  empresaId: string | null;
  permisoLectura: PermisoCodigo;
  confirmado: boolean;
  vinculadoPor: string;
  vinculadoEn: string;
}

export interface MaterialRecord {
  id: string;
  nombre: string;
  codigo: string;
}

export interface ProcesoRecord {
  id: string;
  nombre: string;
}

export interface MaquinaRecord {
  id: string;
  nombre: string;
  area: string;
}

export interface TurnoRecord {
  id: string;
  nombre: string;
  horaInicio: string; // HH:mm
  horaFin: string; // HH:mm
}

export interface DimensionComponente {
  nombre: string;
  valor: string;
  unidad: string;
}

export interface PlanoComponenteRecord {
  revision: string;
  archivoId: string;
  vinculadoPor: string;
  vinculadoEn: string;
}

export interface ComponenteRecord {
  id: string;
  numeroParte: string;
  numeroParteNormalizado: string;
  nombre: string;
  descripcion: string;
  materialId: string;
  dimensiones: DimensionComponente[];
  procesoIds: string[];
  foto: string;
  planoVigente: PlanoComponenteRecord | null;
  version: number;
  creadoPor: string;
  creadoEn: string;
  actualizadoPor: string;
  actualizadoEn: string;
}

export interface PedidoItemRecord {
  id: string;
  componenteId: string;
  cantidad: number;
}

export interface PedidoAceptadoRecord {
  id: string;
  empresaId: string;
  referencia: string;
  fechaAceptacion: string; // YYYY-MM-DD
  versionCotizacionId: string | null;
  fechaAprobada: string | null;
  items: PedidoItemRecord[];
  creadoEn: string;
}

export type EstadoOrden =
  | 'pendiente'
  | 'programada'
  | 'en_produccion'
  | 'pendiente_calidad'
  | 'entregada';

export type PrioridadOrden = 'normal' | 'alta';

export interface OrdenRecord {
  id: string;
  numeroOrden: string;
  pedidoId: string;
  pedidoItemId: string;
  empresaId: string;
  componenteId: string;
  cantidad: number;
  saldo: number;
  fechaRequerida: string; // YYYY-MM-DD
  fechaPrevista: string | null;
  prioridad: PrioridadOrden;
  estado: EstadoOrden;
  operacionFinalId: string | null;
  observacion: string;
  version: number;
  creadaPor: string;
  creadaEn: string;
  actualizadaPor: string;
  actualizadaEn: string;
}

export interface OperacionRecord {
  id: string;
  ordenId: string;
  secuencia: number;
  procesoId: string;
  maquinaId: string;
  operarioId: string;
  fecha: string; // YYYY-MM-DD
  turnoId: string | null;
  inicio: string | null; // ISO UTC
  fin: string | null; // ISO UTC
  cantidadObjetivo: number;
  saldo: number;
  tieneAvances: boolean;
}

export interface HistorialProgramacionRecord {
  id: string;
  ordenId: string;
  versionOrden: number;
  responsableId: string;
  fechaPrevista: string | null;
  prioridad: PrioridadOrden;
  conflictoConfirmado: boolean;
  motivoConflicto: string | null;
  registradoEn: string;
}

export interface AvanceRecord {
  id: string;
  ordenId: string;
  operacionId: string;
  maquinaId: string;
  operarioId: string;
  cantidad: number;
  duracionMin: number;
  fechaEjecucion: string; // ISO UTC
  cantidadEfectiva: number;
  duracionMinEfectiva: number;
  nota: string | null;
  version: number;
  creadoEn: string;
}

export interface AjusteAvanceRecord {
  id: string;
  avanceId: string;
  cantidadAnterior: number;
  cantidadAplicada: number;
  duracionMinAnterior: number;
  duracionMinAplicada: number;
  motivo: string;
  autorId: string;
  creadoEn: string;
}

export interface ContactoSolicitud {
  nombre?: string;
  email?: string;
  telefono?: string;
}

export interface SolicitudRecord {
  id: string;
  codigo: string;
  empresaId: string;
  descripcion: string;
  cantidad: number;
  contacto: ContactoSolicitud | null;
  referencia: string | null;
  archivoIds: string[];
  creadaPor: string;
  creadaEn: string;
}

export type OrigenCotizacion =
  | { tipo: 'componente'; componenteId: string; empresaId: string }
  | { tipo: 'solicitud'; solicitudId: string; componenteId?: string };

export interface LineaCostoEntrada {
  clase: 'material' | 'proceso' | 'otro';
  concepto: string;
  unidad: string;
  cantidadPorUnidad: string;
  costoUnitario: string | null;
  referencia?: string;
  vigenteHasta?: string;
  supuestoManual?: {
    origen: string;
    justificacion: string;
  };
}

export interface DatosCalculoEntrada {
  cantidad: number;
  moneda: string;
  margenPct: string;
  costos: LineaCostoEntrada[];
  supuestos: string[];
}

export interface DesgloseCalculo {
  clase: 'material' | 'proceso' | 'otro';
  concepto: string;
  unidad: string;
  cantidadPorUnidad: string;
  costoUnitario: string | null;
  subtotal: string | null;
  subtotalPorUnidad: string | null;
  referencia: string | null;
  vigenteHasta: string | null;
  supuestoManual: { origen: string; justificacion: string } | null;
}

export interface AdvertenciaCalculo {
  codigo: string;
  mensaje: string;
  bloqueaAprobacion: boolean;
}

export interface ResultadoCalculo {
  costoUnitario: string | null;
  costoParcialConocido: string;
  precioUnitario: string | null;
  importeTotal: string | null;
  moneda: string;
  cantidad: number;
  fechaCalculo: string;
  desglose: DesgloseCalculo[];
  advertencias: AdvertenciaCalculo[];
}

export type EstadoVersionCotizacion =
  | 'borrador'
  | 'pendiente_revision'
  | 'aprobada'
  | 'observada'
  | 'rechazada';

export interface CotizacionRecord {
  id: string;
  codigo: string;
  empresaId: string;
  origen: OrigenCotizacion;
  referenciaEmite: string | null;
  versionActualId: string;
  versionPublicadaId: string | null;
  creadaPor: string;
  creadaEn: string;
  actualizadaEn: string;
}

export interface VersionCotizacionRecord {
  id: string;
  cotizacionId: string;
  numero: number;
  estado: EstadoVersionCotizacion;
  fechaPropuesta: string | null;
  datos: DatosCalculoEntrada;
  calculo: ResultadoCalculo;
  enviadaPor: string | null;
  enviadaEn: string | null;
  creadaPor: string;
  creadaEn: string;
}

export interface DecisionCotizacionRecord {
  id: string;
  cotizacionId: string;
  versionId: string;
  resultado: 'aprobar' | 'observar' | 'rechazar';
  estado: 'aprobada' | 'observada' | 'rechazada';
  fechaConfirmada: string | null;
  motivo: string | null;
  autorId: string;
  decididaEn: string;
}

export interface CotizacionPublica {
  id: string;
  codigo: string;
  versionPublicada: number;
  importeTotal: string;
  moneda: string;
  fechaAprobada: string;
}

export interface PublicacionCotizacionRecord {
  id: string;
  cotizacionId: string;
  versionId: string;
  activa: boolean;
  publicadaPor: string;
  publicadaEn: string;
  vista: CotizacionPublica;
}

export interface InspeccionRecord {
  id: string;
  operacionId?: string | null;
  loteCodigo?: string | null;
  cantidadInspeccionada?: number | null;
  mediciones?: import('@/modules/calidad/quality-port').MedicionInspeccion[];
  ordenId: string | null;
  componenteId: string;
  fecha: string;
  responsableId: string;
  observacion: string;
  resultado: 'conforme' | 'observada' | 'no_conforme';
  resultadoEfectivo: 'conforme' | 'observada' | 'no_conforme';
  certificadoArchivoId: string | null;
  version: number;
}

export interface EntregaRecord {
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

export interface RegistroIdempotencia {
  claveCompuesta: string;
  hashEntrada: string;
  status: number;
  body: unknown;
  location: string | null;
  creadoEn: string;
}

export interface SycloxDatabase {
  importacionesMateriales?: {
    id: string; huella: string; archivo: string; autorId: string; fecha: string;
    registros: { origen: string; ordenId: string; consumoId: string }[];
  }[];
  preparacionesTecnicas?: {
    id: string; ordenId: string; componenteId: string; revision: string; archivoId: string;
    estado: 'pendiente' | 'en_revision' | 'aprobada'; version: number;
    historial: { accion: string; actorId: string; fecha: string }[];
  }[];
  instruccionesOperacion?: { operacionId: string; preparacionId: string; actorId: string; fecha: string }[];
  auditoriaRoles?: {
    id: string; actorId: string; usuarioId: string; anterior: PerfilCodigo[];
    siguiente: PerfilCodigo[]; motivo: string; creadoEn: string; version: number;
  }[];
  empresas: EmpresaRecord[];
  usuarios: UsuarioRecord[];
  membresias: MembresiaClienteRecord[];
  sesiones: SesionRecord[];
  recuperaciones: SolicitudRecuperacionRecord[];
  archivos: ArchivoPrivadoRecord[];
  vinculosArchivos: VinculoArchivoRecord[];
  materiales: MaterialRecord[];
  consumos?: import('@/modules/materiales/materials-port').ConsumoVista[];
  ajustesConsumo?: import('@/modules/materiales/materials-port').AjusteConsumoVista[];
  reportesMaterialPlanta?: ReporteMaterialPlantaRecord[];
  procesos: ProcesoRecord[];
  maquinas: MaquinaRecord[];
  turnos: TurnoRecord[];
  componentes: ComponenteRecord[];
  pedidosAceptados: PedidoAceptadoRecord[];
  ordenes: OrdenRecord[];
  operaciones: OperacionRecord[];
  eventosOperacion?: import('@/modules/produccion/execution-port').EventoOperacion[];
  historialProgramacion: HistorialProgramacionRecord[];
  avances: AvanceRecord[];
  ajustesAvance: AjusteAvanceRecord[];
  solicitudes: SolicitudRecord[];
  cotizaciones: CotizacionRecord[];
  versionesCotizacion: VersionCotizacionRecord[];
  decisionesCotizacion: DecisionCotizacionRecord[];
  publicacionesCotizacion: PublicacionCotizacionRecord[];
  inspecciones: InspeccionRecord[];
  liberaciones?: import('@/modules/calidad/quality-port').LiberacionVista[];
  recepciones?: import('@/modules/calidad/quality-port').RecepcionVista[];
  regularizaciones?: {
    id: string; inspeccionId: string; resultadoAnterior: InspeccionRecord['resultado'];
    resultado: InspeccionRecord['resultado']; motivo: string; evidenciaId?: string | null; actorId: string; creadaEn: string;
  }[];
  personalAdminDemo?: PersonalAdminRecord[];
  marcacionesAsistenciaDemo?: MarcacionAsistenciaDemoRecord[];
  revisionesAsistenciaDemo?: RevisionAsistenciaDemoRecord[];
  liquidacionesPersonalDemo?: LiquidacionPersonalDemoRecord[];
  pagosPersonalDemo?: PagoPersonalDemoRecord[];
  movimientosFinancierosDemo?: MovimientoFinancieroDemoRecord[];
  reportesPosventa?: ReportePosventaRecord[];
  evaluacionesPosventa?: EvaluacionPosventaRecord[];
  entregas: EntregaRecord[];
  idempotencia: RegistroIdempotencia[];
  contadores: {
    orden: number;
    solicitud: number;
    cotizacion: number;
    reporte?: number;
  };
}

export interface PersonalAdminRecord {
  id: string;
  codigo: string;
  nombre: string;
  cargo: string;
  area: string;
  tarifaHoraCentimos: number;
  activo: boolean;
  version: number;
  creadoPor: string;
  creadoEn: string;
  actualizadoPor: string;
  actualizadoEn: string;
}

export interface MarcacionAsistenciaDemoRecord {
  id: string;
  trabajadorId: string;
  fecha: string;
  hora: string;
  tipo: 'entrada' | 'salida';
  origen: 'demo_semilla' | 'manual';
  nota: string;
  registradoPor: string;
  registradoEn: string;
}

export interface RevisionAsistenciaDemoRecord {
  id: string;
  trabajadorId: string;
  fecha: string;
  entrada: string;
  salida: string;
  motivo: string;
  actorId: string;
  actorNombre: string;
  creadoEn: string;
}

export interface HistorialLiquidacionDemoItem {
  accion: 'revisar' | 'aprobar' | 'pago' | 'reabrir';
  detalle: string;
  actorId: string;
  actorNombre: string;
  fecha: string;
}

export interface LiquidacionPersonalDemoRecord {
  id: string;
  trabajadorId: string;
  periodo: string; // YYYY-MM
  estado: 'pendiente' | 'revisado' | 'aprobado';
  minutosValidados: number;
  tarifaHoraCentimos: number;
  importeAutorizadoCentimos: number;
  version: number;
  actualizadoPor: string;
  actualizadoPorNombre: string;
  actualizadoEn: string;
  historial: HistorialLiquidacionDemoItem[];
}

export interface PagoPersonalDemoRecord {
  id: string;
  liquidacionId: string;
  trabajadorId: string;
  periodo: string;
  fechaPago: string;
  montoCentimos: number;
  referencia: string;
  nota: string;
  ajusteAuditado: boolean;
  motivoAjuste: string | null;
  actorId: string;
  actorNombre: string;
  creadoEn: string;
}

export interface MovimientoFinancieroDemoRecord {
  id: string;
  tipo: 'cobro' | 'pago';
  estado: 'pendiente' | 'registrado';
  tercero: string;
  documento: string;
  concepto: string;
  centimos: number;
  fecha: string;
  vence: string;
  version: number;
  creadoPor: string;
  creadoEn: string;
  actualizadoPor: string;
  actualizadoEn: string;
  historial: {
    accion: 'crear' | 'editar' | 'estado';
    detalle: string;
    actorId: string;
    actorNombre: string;
    fecha: string;
  }[];
}

export interface ReporteMaterialPlantaRecord {
  id: string;
  ordenId: string;
  operacionId: string;
  secuencia: number;
  procesoNombre: string;
  materialId: string;
  materialNombre: string;
  unidad: 'kg' | 'm' | 'unidad';
  cantidad: string;
  fecha: string;
  nota: string | null;
  estado: 'pendiente' | 'confirmado' | 'descartado';
  reportadoPorId: string;
  reportadoPorNombre: string;
  reportadoEn: string;
  consumoId: string | null;
  resueltoPorId: string | null;
  resueltoPorNombre: string | null;
  resueltoEn: string | null;
  motivoResolucion: string | null;
}

export type CanalReportePosventa = 'portal' | 'interno';
export type TipoReportePosventa = 'encuesta' | 'incidencia' | 'seguimiento';
export type FuenteReportePosventa = 'portal_cliente' | 'correo' | 'campo';
export type EstadoReportePosventa = 'pendiente' | 'validado' | 'observado' | 'rechazado';
export type ResultadoEvaluacionPosventa = 'validado' | 'observado' | 'rechazado' | 'aclaracion';

export interface ReportePosventaRecord {
  id: string;
  codigo: string;
  canal: CanalReportePosventa;
  fuente: FuenteReportePosventa;
  tipo: TipoReportePosventa;
  empresaId: string | null;
  pedidoId: string | null;
  entregaId: string | null;
  componenteId: string | null;
  fechaReporte: string;
  valoracion: number | null;
  observacion: string;
  horasUso: number | null;
  archivoIds: string[];
  estadoVinculo: 'pendiente' | 'vinculado';
  estado: EstadoReportePosventa;
  creadoPor: string;
  creadoEn: string;
  version: number;
}

export interface EvaluacionPosventaRecord {
  id: string;
  reporteId: string;
  resultado: ResultadoEvaluacionPosventa;
  conclusion: string;
  recomendacion: string | null;
  especialistaId: string;
  evaluadaEn: string;
  versionRevisada: number;
}
