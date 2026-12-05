import { randomUUID } from 'node:crypto';
import type { Actor } from '@/server/auth/actor';
import { requireAnyPermission, requirePermission } from '@/server/auth/guards';
import { readState, withTransaction } from '@/server/db/storage';
import type {
  HistorialLiquidacionDemoItem,
  LiquidacionPersonalDemoRecord,
  MarcacionAsistenciaDemoRecord,
  MovimientoFinancieroDemoRecord,
  PagoPersonalDemoRecord,
  PersonalAdminRecord,
  RevisionAsistenciaDemoRecord,
  SycloxDatabase,
} from '@/server/db/types';
import { hashPayload, runIdempotentTransaction } from '@/server/http/idempotency';
import { DomainError, type FieldError } from '@/server/http/problem';
import { demoEmployees, demoPunches, duration, estimateAttendancePay } from './attendance-demo';
import { movimientosSeedDemo } from './finance-demo';

const VALID_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const VALID_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function invalid(detail: string, errors?: FieldError[]): never {
  throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail, errors });
}

function conflict(code: string, detail: string): never {
  throw new DomainError({ status: 409, code, detail });
}

function missing(detail = 'Recurso no disponible.'): never {
  throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail });
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function assertValidDate(raw: unknown, campo: string): string {
  const v = text(raw);
  if (!VALID_DATE_RE.test(v)) {
    invalid(`El campo ${campo} debe tener formato YYYY-MM-DD.`, [{ campo, mensaje: 'Fecha inválida.' }]);
  }
  const d = new Date(`${v}T00:00:00Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
    invalid(`El campo ${campo} no es una fecha válida.`, [{ campo, mensaje: 'Fecha inválida.' }]);
  }
  return v;
}

function assertValidPeriod(raw: unknown): string {
  const v = text(raw);
  if (!VALID_PERIOD_RE.test(v)) {
    invalid('El periodo debe tener formato YYYY-MM.', [{ campo: 'periodo', mensaje: 'Periodo inválido.' }]);
  }
  return v;
}

function assertValidTime(raw: unknown, campo: string): string {
  const v = text(raw);
  if (!VALID_TIME_RE.test(v)) {
    invalid(`El campo ${campo} debe tener formato HH:mm.`, [{ campo, mensaje: 'Hora inválida.' }]);
  }
  return v;
}

export function parseDecimalToCentimos(raw: unknown, campo: string, allowZero = false): number {
  const rawStr = typeof raw === 'number' ? String(raw) : text(raw);
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(rawStr)) {
    invalid(`El importe de ${campo} debe ser decimal positivo con hasta 2 decimales.`, [
      { campo, mensaje: 'Importe inválido.' },
    ]);
  }
  const [intPart, fracPart = ''] = rawStr.split('.');
  const centimos = Number(intPart) * 100 + Number(fracPart.padEnd(2, '0'));
  if (!Number.isSafeInteger(centimos) || (allowZero ? centimos < 0 : centimos <= 0)) {
    invalid(`El importe de ${campo} debe ser mayor a cero.`, [{ campo, mensaje: 'Debe ser positivo.' }]);
  }
  return centimos;
}

export function formatCentimosInput(centimos: number): string {
  return (centimos / 100).toFixed(2);
}

const DEFAULT_CARGO_AREA: Record<string, { cargo: string; area: string }> = {
  'DEMO-01': { cargo: 'Operario CNC', area: 'Mecanizado' },
  'DEMO-02': { cargo: 'Inspector de Calidad', area: 'Calidad' },
};

function buildSeedPersonal(ts = '2026-11-30T10:00:00.000Z'): PersonalAdminRecord[] {
  return demoEmployees.map((emp) => ({
    id: emp.id,
    codigo: emp.id,
    nombre: emp.name,
    cargo: DEFAULT_CARGO_AREA[emp.id]?.cargo ?? 'Operario técnico',
    area: DEFAULT_CARGO_AREA[emp.id]?.area ?? 'Planta',
    tarifaHoraCentimos: emp.rate * 100,
    activo: true,
    version: 1,
    creadoPor: 'seed',
    creadoEn: ts,
    actualizadoPor: 'seed',
    actualizadoEn: ts,
  }));
}

function buildSeedPunches(ts = '2026-11-30T10:00:00.000Z'): MarcacionAsistenciaDemoRecord[] {
  return demoPunches.map((p, idx) => ({
    id: `m-seed-${idx + 1}`,
    trabajadorId: p.employeeId,
    fecha: p.date,
    hora: p.time,
    tipo: p.kind,
    origen: 'demo_semilla',
    nota: 'Marcación base de demostración',
    registradoPor: 'seed',
    registradoEn: ts,
  }));
}

function buildSeedMovimientos(ts = '2026-11-30T10:00:00.000Z'): MovimientoFinancieroDemoRecord[] {
  return movimientosSeedDemo.map((item) => ({
    ...item,
    version: 1,
    creadoPor: 'seed',
    creadoEn: ts,
    actualizadoPor: 'seed',
    actualizadoEn: ts,
    historial: [
      {
        accion: 'crear',
        detalle: 'Movimiento inicial de demostración',
        actorId: 'seed',
        actorNombre: 'Sistema DEMO',
        fecha: ts,
      },
    ],
  }));
}

function getPersonalList(db: SycloxDatabase): PersonalAdminRecord[] {
  return db.personalAdminDemo ?? buildSeedPersonal();
}

function ensurePersonalList(db: SycloxDatabase): PersonalAdminRecord[] {
  if (!db.personalAdminDemo) db.personalAdminDemo = buildSeedPersonal();
  return db.personalAdminDemo;
}

function getMarcacionesList(db: SycloxDatabase): MarcacionAsistenciaDemoRecord[] {
  return db.marcacionesAsistenciaDemo ?? buildSeedPunches();
}

function ensureMarcacionesList(db: SycloxDatabase): MarcacionAsistenciaDemoRecord[] {
  if (!db.marcacionesAsistenciaDemo) db.marcacionesAsistenciaDemo = buildSeedPunches();
  return db.marcacionesAsistenciaDemo;
}

function getMovimientosList(db: SycloxDatabase): MovimientoFinancieroDemoRecord[] {
  return db.movimientosFinancierosDemo ?? buildSeedMovimientos();
}

function ensureMovimientosList(db: SycloxDatabase): MovimientoFinancieroDemoRecord[] {
  if (!db.movimientosFinancierosDemo) db.movimientosFinancierosDemo = buildSeedMovimientos();
  return db.movimientosFinancierosDemo;
}

// ---------- PERSONAL DEMO ----------

export interface PersonalAdminVista extends PersonalAdminRecord {
  jornadasCount: number;
  pagosCount: number;
}

export async function listarPersonalAdmin(
  actor: Actor,
  filters: { q?: string; estado?: string; area?: string } = {},
) {
  requirePermission(actor, 'finanzas.demo.leer');
  const db = await readState();
  const base = getPersonalList(db);
  const punches = getMarcacionesList(db);
  const reviews = db.revisionesAsistenciaDemo ?? [];
  const pagos = db.pagosPersonalDemo ?? [];

  const term = text(filters.q).toLocaleLowerCase('es-PE');
  const estado = text(filters.estado);
  const area = text(filters.area).toLocaleLowerCase('es-PE');

  const allViews: PersonalAdminVista[] = base.map((p) => {
    const dayKeys = new Set<string>();
    for (const m of punches) if (m.trabajadorId === p.id) dayKeys.add(m.fecha);
    for (const r of reviews) if (r.trabajadorId === p.id) dayKeys.add(r.fecha);
    const pagosCount = pagos.filter((pay) => pay.trabajadorId === p.id).length;
    return {
      ...p,
      jornadasCount: dayKeys.size,
      pagosCount,
    };
  });

  const areas = Array.from(new Set(base.map((p) => p.area))).sort((a, b) => a.localeCompare(b));
  const items = allViews
    .filter((p) => {
      if (estado === 'activo' && !p.activo) return false;
      if (estado === 'inactivo' && p.activo) return false;
      if (area && p.area.toLocaleLowerCase('es-PE') !== area) return false;
      if (
        term &&
        ![p.codigo, p.nombre, p.cargo, p.area].some((field) =>
          field.toLocaleLowerCase('es-PE').includes(term),
        )
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => Number(b.activo) - Number(a.activo) || a.codigo.localeCompare(b.codigo));

  const activos = base.filter((p) => p.activo).length;
  const inactivos = base.length - activos;
  const tarifaPromedioCentimos =
    activos > 0
      ? Math.round(
          base.filter((p) => p.activo).reduce((sum, p) => sum + p.tarifaHoraCentimos, 0) / activos,
        )
      : 0;

  return {
    items,
    areas,
    totales: {
      total: base.length,
      activos,
      inactivos,
      tarifaPromedioCentimos,
    },
  };
}

export async function crearTrabajadorAdmin(
  actor: Actor,
  body: Record<string, unknown>,
  idempotencyKey: string | null,
) {
  requirePermission(actor, 'finanzas.demo.administrar');
  const nombre = text(body.nombre);
  const cargo = text(body.cargo);
  const area = text(body.area);
  const rawCodigo = text(body.codigo).toUpperCase();
  const tarifaHoraCentimos = parseDecimalToCentimos(body.tarifaHora, 'tarifaHora');

  if (!nombre || nombre.length < 3 || nombre.length > 100) {
    invalid('Indica el nombre del trabajador (entre 3 y 100 caracteres).', [
      { campo: 'nombre', mensaje: 'Nombre requerido.' },
    ]);
  }
  if (!cargo || cargo.length > 80) {
    invalid('Indica el cargo administrativo o de planta.', [{ campo: 'cargo', mensaje: 'Cargo requerido.' }]);
  }
  if (!area || area.length > 80) {
    invalid('Indica el área asignada.', [{ campo: 'area', mensaje: 'Área requerida.' }]);
  }

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: '/api/v1/finanzas/personal',
    idempotencyKey,
    payloadHash: hashPayload({ nombre, cargo, area, rawCodigo, tarifaHoraCentimos }),
    execute: (db) => {
      const list = ensurePersonalList(db);
      let codigo = rawCodigo;
      if (!codigo) {
        let seq = list.length + 1;
        do {
          codigo = `PER-DEMO-${String(seq).padStart(2, '0')}`;
          seq += 1;
        } while (list.some((p) => p.codigo.toUpperCase() === codigo));
      } else if (list.some((p) => p.codigo.toUpperCase() === codigo)) {
        conflict('CODIGO_DUPLICADO', `Ya existe un trabajador con el código ${codigo}.`);
      }

      const now = new Date().toISOString();
      const record: PersonalAdminRecord = {
        id: `per-${randomUUID().slice(0, 8)}`,
        codigo,
        nombre,
        cargo,
        area,
        tarifaHoraCentimos,
        activo: true,
        version: 1,
        creadoPor: actor.usuarioId,
        creadoEn: now,
        actualizadoPor: actor.usuarioId,
        actualizadoEn: now,
      };
      list.push(record);
      return { status: 201, data: record };
    },
  });
}

export async function actualizarTrabajadorAdmin(
  actor: Actor,
  trabajadorId: string,
  body: Record<string, unknown>,
) {
  requirePermission(actor, 'finanzas.demo.administrar');
  const versionEsperada =
    typeof body.versionEsperada === 'number' ? body.versionEsperada : Number(body.versionEsperada);
  if (!Number.isInteger(versionEsperada) || versionEsperada < 1) {
    invalid('El campo versionEsperada es obligatorio.', [
      { campo: 'versionEsperada', mensaje: 'Versión requerida.' },
    ]);
  }

  const hasNombre = body.nombre !== undefined;
  const hasCargo = body.cargo !== undefined;
  const hasArea = body.area !== undefined;
  const hasTarifa = body.tarifaHora !== undefined;
  const hasActivo = typeof body.activo === 'boolean';

  const nombre = hasNombre ? text(body.nombre) : undefined;
  const cargo = hasCargo ? text(body.cargo) : undefined;
  const area = hasArea ? text(body.area) : undefined;
  const tarifaHoraCentimos = hasTarifa
    ? parseDecimalToCentimos(body.tarifaHora, 'tarifaHora')
    : undefined;

  if (hasNombre && (!nombre || nombre.length < 3 || nombre.length > 100)) {
    invalid('Nombre inválido.', [{ campo: 'nombre', mensaje: 'Entre 3 y 100 caracteres.' }]);
  }
  if (hasCargo && (!cargo || cargo.length > 80)) {
    invalid('Cargo inválido.', [{ campo: 'cargo', mensaje: 'Requerido.' }]);
  }
  if (hasArea && (!area || area.length > 80)) {
    invalid('Área inválida.', [{ campo: 'area', mensaje: 'Requerido.' }]);
  }
  if (!hasNombre && !hasCargo && !hasArea && !hasTarifa && !hasActivo) {
    invalid('Indica al menos un cambio para guardar.');
  }

  return withTransaction((db) => {
    const list = ensurePersonalList(db);
    const worker = list.find((p) => p.id === trabajadorId || p.codigo === trabajadorId);
    if (!worker) missing('Trabajador DEMO no encontrado.');
    if (worker.version !== versionEsperada) {
      conflict('VERSION_DESACTUALIZADA', 'El registro del trabajador cambió. Recarga antes de editar.');
    }
    if (nombre !== undefined) worker.nombre = nombre;
    if (cargo !== undefined) worker.cargo = cargo;
    if (area !== undefined) worker.area = area;
    if (tarifaHoraCentimos !== undefined) worker.tarifaHoraCentimos = tarifaHoraCentimos;
    if (hasActivo) worker.activo = body.activo as boolean;
    worker.version += 1;
    worker.actualizadoPor = actor.usuarioId;
    worker.actualizadoEn = new Date().toISOString();
    return worker;
  });
}

// ---------- ASISTENCIA ----------

export type EstadoJornadaDemo =
  | 'Validado'
  | 'Pendiente de revisión'
  | 'Incompleto'
  | 'Completo sin validar';

export interface JornadaAsistenciaVista {
  id: string;
  trabajador: {
    id: string;
    codigo: string;
    nombre: string;
    cargo: string;
    area: string;
    tarifaHoraCentimos: number;
    activo: boolean;
  };
  fecha: string;
  original: { entry: string; exit: string };
  marcaciones: MarcacionAsistenciaDemoRecord[];
  duplicado: boolean;
  incompleta: boolean;
  revisada: RevisionAsistenciaDemoRecord | null;
  historial: RevisionAsistenciaDemoRecord[];
  minutosRegistrados: number | null;
  minutosComputables: number;
  estado: EstadoJornadaDemo;
  motivoNoPagable: string | null;
}

function projectAttendanceRows(db: SycloxDatabase, periodo: string): JornadaAsistenciaVista[] {
  const workers = getPersonalList(db);
  const punches = getMarcacionesList(db).filter((m) => m.fecha.startsWith(periodo));
  const reviews = (db.revisionesAsistenciaDemo ?? []).filter((r) => r.fecha.startsWith(periodo));
  const liquidaciones = (db.liquidacionesPersonalDemo ?? []).filter((l) => l.periodo === periodo);
  const pagos = (db.pagosPersonalDemo ?? []).filter((p) => p.periodo === periodo);

  const seedDates = ['2026-12-01', '2026-12-02', '2026-12-03'].filter((d) => d.startsWith(periodo));
  const allDates = Array.from(
    new Set([
      ...seedDates,
      ...punches.map((m) => m.fecha),
      ...reviews.map((r) => r.fecha),
    ]),
  ).sort();

  if (allDates.length === 0) return [];

  const rows: JornadaAsistenciaVista[] = [];
  for (const fecha of allDates) {
    for (const worker of workers) {
      const dayPunches = punches
        .filter((m) => m.fecha === fecha && m.trabajadorId === worker.id)
        .sort((a, b) => a.hora.localeCompare(b.hora) || a.id.localeCompare(b.id));
      const dayReviews = reviews
        .filter((r) => r.fecha === fecha && r.trabajadorId === worker.id)
        .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
      const hasHistory =
        dayPunches.length > 0 ||
        dayReviews.length > 0 ||
        liquidaciones.some((l) => l.trabajadorId === worker.id) ||
        pagos.some((p) => p.trabajadorId === worker.id);

      // Trabajador inactivo solo aparece si tiene registros o actividad histórica en ese periodo
      if (!worker.activo && !hasHistory) continue;
      // Para fechas creadas manualmente fuera de los días semilla, mostrar solo trabajadores con actividad ese día
      if (!seedDates.includes(fecha) && dayPunches.length === 0 && dayReviews.length === 0) continue;

      const entries = dayPunches.filter((m) => m.tipo === 'entrada');
      const exits = dayPunches.filter((m) => m.tipo === 'salida');
      const original = { entry: entries[0]?.hora ?? '', exit: exits[0]?.hora ?? '' };
      const revisada = dayReviews.at(-1) ?? null;
      const duplicado = entries.length > 1 || exits.length > 1;
      const origDuration =
        !duplicado && original.entry && original.exit
          ? duration(original.entry, original.exit)
          : null;
      const incompleta = !duplicado && (!original.entry || !original.exit || origDuration === null);
      const minutosRegistrados = revisada
        ? duration(revisada.entrada, revisada.salida)
        : origDuration;
      const minutosComputables = revisada ? (duration(revisada.entrada, revisada.salida) ?? 0) : 0;

      let estado: EstadoJornadaDemo;
      let motivoNoPagable: string | null = null;
      if (revisada) {
        estado = 'Validado';
      } else if (duplicado) {
        estado = 'Pendiente de revisión';
        motivoNoPagable = 'Marcaciones duplicadas: valida la entrada y salida definitivas para habilitar el cómputo.';
      } else if (incompleta) {
        estado = 'Incompleto';
        motivoNoPagable = 'Jornada incompleta (falta entrada o salida válida): corrige y valida la jornada.';
      } else {
        estado = 'Completo sin validar';
        motivoNoPagable = 'Jornada completa aún sin validar: solo las horas validadas se computan para pago.';
      }

      rows.push({
        id: `${worker.id}:${fecha}`,
        trabajador: {
          id: worker.id,
          codigo: worker.codigo,
          nombre: worker.nombre,
          cargo: worker.cargo,
          area: worker.area,
          tarifaHoraCentimos: worker.tarifaHoraCentimos,
          activo: worker.activo,
        },
        fecha,
        original,
        marcaciones: dayPunches,
        duplicado,
        incompleta,
        revisada,
        historial: dayReviews,
        minutosRegistrados,
        minutosComputables,
        estado,
        motivoNoPagable,
      });
    }
  }

  return rows;
}

export async function consultarAsistenciaPeriodo(
  actor: Actor,
  periodoInput = '2026-12',
  filters: { trabajadorId?: string; estado?: string } = {},
) {
  requirePermission(actor, 'finanzas.demo.leer');
  const periodo = assertValidPeriod(periodoInput);
  const db = await readState();
  const allRows = projectAttendanceRows(db, periodo);
  const workers = getPersonalList(db);

  const workerFilter = text(filters.trabajadorId);
  const estadoFilter = text(filters.estado);

  const rows = allRows.filter((row) => {
    if (workerFilter && row.trabajador.id !== workerFilter) return false;
    if (estadoFilter && row.estado !== estadoFilter) return false;
    return true;
  });

  const minutosRegistrados = rows.reduce((sum, r) => sum + (r.minutosRegistrados ?? 0), 0);
  const minutosValidados = rows.reduce((sum, r) => sum + r.minutosComputables, 0);
  const minutosPendientesValidacion = rows
    .filter((r) => !r.revisada)
    .reduce((sum, r) => sum + (r.minutosRegistrados ?? 0), 0);
  const jornadasValidadas = rows.filter((r) => r.revisada !== null).length;
  const jornadasPendientes = rows.length - jornadasValidadas;
  const jornadasInconsistentes = rows.filter((r) => !r.revisada && (r.duplicado || r.incompleta)).length;

  const importeEstimadoValidadoCentimos = rows.reduce(
    (sum, r) =>
      sum + (estimateAttendancePay(formatCentimosInput(r.trabajador.tarifaHoraCentimos), r.minutosComputables) ?? 0),
    0,
  );

  return {
    periodo,
    trabajadores: workers.map((w) => ({
      id: w.id,
      codigo: w.codigo,
      nombre: w.nombre,
      cargo: w.cargo,
      area: w.area,
      activo: w.activo,
    })),
    rows,
    resumen: {
      totalJornadas: rows.length,
      jornadasValidadas,
      jornadasPendientes,
      jornadasInconsistentes,
      minutosRegistrados,
      minutosPendientesValidacion,
      minutosValidados,
      minutosComputables: minutosValidados,
      importeEstimadoValidadoCentimos,
    },
  };
}

export async function registrarMarcacionManual(
  actor: Actor,
  body: Record<string, unknown>,
  idempotencyKey: string | null,
) {
  requirePermission(actor, 'asistencia.demo.revisar');
  const trabajadorId = text(body.trabajadorId);
  const fecha = assertValidDate(body.fecha, 'fecha');
  const hora = assertValidTime(body.hora, 'hora');
  const tipoRaw = text(body.tipo);
  const tipo = tipoRaw === 'entrada' || tipoRaw === 'salida' ? tipoRaw : null;
  const nota = text(body.nota) || 'Marcación manual registrada por Administración';

  if (!trabajadorId) {
    invalid('Selecciona un trabajador.', [{ campo: 'trabajadorId', mensaje: 'Trabajador requerido.' }]);
  }
  if (!tipo) {
    invalid('El tipo debe ser entrada o salida.', [{ campo: 'tipo', mensaje: 'Tipo inválido.' }]);
  }

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: '/api/v1/finanzas/asistencia/marcaciones',
    idempotencyKey,
    payloadHash: hashPayload({ trabajadorId, fecha, hora, tipo, nota }),
    execute: (db) => {
      const worker = getPersonalList(db).find((w) => w.id === trabajadorId);
      if (!worker) missing('El trabajador indicado no existe.');
      if (!worker.activo) {
        conflict('ESTADO_NO_PERMITE', 'No se pueden agregar nuevas marcaciones a un trabajador inactivo.');
      }

      const list = ensureMarcacionesList(db);
      const record: MarcacionAsistenciaDemoRecord = {
        id: `m-${randomUUID().slice(0, 8)}`,
        trabajadorId: worker.id,
        fecha,
        hora,
        tipo,
        origen: 'manual',
        nota: nota.slice(0, 160),
        registradoPor: actor.usuarioId,
        registradoEn: new Date().toISOString(),
      };
      list.push(record);
      return { status: 201, data: record };
    },
  });
}

export async function validarJornadaAsistencia(
  actor: Actor,
  body: Record<string, unknown>,
  idempotencyKey: string | null,
) {
  requirePermission(actor, 'asistencia.demo.revisar');
  const trabajadorId = text(body.trabajadorId);
  const fecha = assertValidDate(body.fecha, 'fecha');
  const entrada = assertValidTime(body.entrada, 'entrada');
  const salida = assertValidTime(body.salida, 'salida');
  const motivo = text(body.motivo);

  if (!trabajadorId) {
    invalid('Trabajador requerido.', [{ campo: 'trabajadorId', mensaje: 'Requerido.' }]);
  }
  if (duration(entrada, salida) === null) {
    invalid('La hora de salida debe ser posterior a la hora de entrada.', [
      { campo: 'salida', mensaje: 'Salida posterior requerida.' },
    ]);
  }
  if (!motivo || motivo.length > 200) {
    invalid('Indica un motivo de validación o corrección (máx. 200 caracteres).', [
      { campo: 'motivo', mensaje: 'Motivo obligatorio.' },
    ]);
  }

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: '/api/v1/finanzas/asistencia/validaciones',
    idempotencyKey,
    payloadHash: hashPayload({ trabajadorId, fecha, entrada, salida, motivo }),
    execute: (db) => {
      const worker = getPersonalList(db).find((w) => w.id === trabajadorId);
      if (!worker) missing('El trabajador indicado no existe.');

      const list = (db.revisionesAsistenciaDemo ??= []);
      const now = new Date().toISOString();
      const revision: RevisionAsistenciaDemoRecord = {
        id: `rev-${randomUUID().slice(0, 8)}`,
        trabajadorId: worker.id,
        fecha,
        entrada,
        salida,
        motivo,
        actorId: actor.usuarioId,
        actorNombre: actor.nombre,
        creadoEn: now,
      };
      list.push(revision);

      // Si ya existía una liquidación aprobada/revisada en ese periodo, recalcular o volver a revisado para evitar inconsistencias
      const periodo = fecha.slice(0, 7);
      const liq = (db.liquidacionesPersonalDemo ?? []).find(
        (l) => l.trabajadorId === worker.id && l.periodo === periodo,
      );
      if (liq) {
        const rowsWorker = projectAttendanceRows(db, periodo).filter((r) => r.trabajador.id === worker.id);
        const minutosValidados = rowsWorker.reduce((sum, r) => sum + r.minutosComputables, 0);
        const tarifa = worker.tarifaHoraCentimos;
        const importe =
          estimateAttendancePay(formatCentimosInput(tarifa), minutosValidados) ?? 0;
        liq.minutosValidados = minutosValidados;
        liq.tarifaHoraCentimos = tarifa;
        liq.importeAutorizadoCentimos = importe;
        if (liq.estado === 'aprobado') {
          liq.estado = 'revisado';
        }
        liq.version += 1;
        liq.actualizadoPor = actor.usuarioId;
        liq.actualizadoPorNombre = actor.nombre;
        liq.actualizadoEn = now;
        liq.historial.push({
          accion: 'reabrir',
          detalle: `Recalculado tras validación de jornada ${fecha} (${minutosValidados} min).`,
          actorId: actor.usuarioId,
          actorNombre: actor.nombre,
          fecha: now,
        });
      }

      return { status: 201, data: revision };
    },
  });
}

// ---------- PAGOS AL PERSONAL DEMO ----------

export type EstadoLiquidacionVisible =
  | 'pendiente'
  | 'revisado'
  | 'aprobado'
  | 'pagado_parcial'
  | 'pagado';

export interface PagoTrabajadorPeriodoVista {
  trabajador: {
    id: string;
    codigo: string;
    nombre: string;
    cargo: string;
    area: string;
    tarifaHoraCentimos: number;
    activo: boolean;
  };
  periodo: string;
  jornadasTotales: number;
  jornadasRevisadas: number;
  jornadasPendientes: number;
  jornadasInconsistentes: number;
  minutosValidados: number;
  tarifaHoraCentimos: number;
  importeEstimadoCentimos: number;
  importeAutorizadoCentimos: number;
  totalPagadoCentimos: number;
  saldoPendienteCentimos: number;
  estadoLiquidacion: 'pendiente' | 'revisado' | 'aprobado';
  estadoVisible: EstadoLiquidacionVisible;
  version: number;
  actualizadoPorNombre: string | null;
  actualizadoEn: string | null;
  pagos: PagoPersonalDemoRecord[];
  historial: LiquidacionPersonalDemoRecord['historial'];
}

function buildPayrollViews(db: SycloxDatabase, periodo: string): PagoTrabajadorPeriodoVista[] {
  const workers = getPersonalList(db);
  const rows = projectAttendanceRows(db, periodo);
  const liquidaciones = (db.liquidacionesPersonalDemo ?? []).filter((l) => l.periodo === periodo);
  const pagosAll = (db.pagosPersonalDemo ?? []).filter((p) => p.periodo === periodo);

  const views: PagoTrabajadorPeriodoVista[] = [];
  for (const worker of workers) {
    const wRows = rows.filter((r) => r.trabajador.id === worker.id);
    const liq = liquidaciones.find((l) => l.trabajadorId === worker.id) ?? null;
    const wPagos = pagosAll
      .filter((p) => p.trabajadorId === worker.id)
      .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn));

    if (wRows.length === 0 && !liq && wPagos.length === 0) continue;

    const jornadasTotales = wRows.length;
    const jornadasRevisadas = wRows.filter((r) => r.revisada !== null).length;
    const jornadasPendientes = jornadasTotales - jornadasRevisadas;
    const jornadasInconsistentes = wRows.filter(
      (r) => !r.revisada && (r.duplicado || r.incompleta),
    ).length;
    const minutosValidados = wRows.reduce((sum, r) => sum + r.minutosComputables, 0);
    const tarifaHoraCentimos =
      liq && liq.estado === 'aprobado' ? liq.tarifaHoraCentimos : worker.tarifaHoraCentimos;
    const importeEstimadoCentimos =
      estimateAttendancePay(formatCentimosInput(worker.tarifaHoraCentimos), minutosValidados) ?? 0;
    const importeAutorizadoCentimos =
      liq && liq.estado === 'aprobado' ? liq.importeAutorizadoCentimos : importeEstimadoCentimos;
    const totalPagadoCentimos = wPagos.reduce((sum, p) => sum + p.montoCentimos, 0);
    const saldoPendienteCentimos = Math.max(0, importeAutorizadoCentimos - totalPagadoCentimos);
    const estadoLiquidacion = liq?.estado ?? 'pendiente';

    let estadoVisible: EstadoLiquidacionVisible = estadoLiquidacion;
    if (wPagos.length > 0 && saldoPendienteCentimos === 0 && importeAutorizadoCentimos > 0) {
      estadoVisible = 'pagado';
    } else if (wPagos.length > 0) {
      estadoVisible = 'pagado_parcial';
    }

    views.push({
      trabajador: {
        id: worker.id,
        codigo: worker.codigo,
        nombre: worker.nombre,
        cargo: worker.cargo,
        area: worker.area,
        tarifaHoraCentimos: worker.tarifaHoraCentimos,
        activo: worker.activo,
      },
      periodo,
      jornadasTotales,
      jornadasRevisadas,
      jornadasPendientes,
      jornadasInconsistentes,
      minutosValidados,
      tarifaHoraCentimos,
      importeEstimadoCentimos,
      importeAutorizadoCentimos,
      totalPagadoCentimos,
      saldoPendienteCentimos,
      estadoLiquidacion,
      estadoVisible,
      version: liq?.version ?? 0,
      actualizadoPorNombre: liq?.actualizadoPorNombre ?? null,
      actualizadoEn: liq?.actualizadoEn ?? null,
      pagos: wPagos,
      historial: liq?.historial ?? [],
    });
  }

  return views.sort((a, b) => a.trabajador.codigo.localeCompare(b.trabajador.codigo));
}

export async function listarPagosPersonalPeriodo(actor: Actor, periodoInput = '2026-12') {
  requirePermission(actor, 'finanzas.demo.leer');
  const periodo = assertValidPeriod(periodoInput);
  const db = await readState();
  const items = buildPayrollViews(db, periodo);

  return {
    periodo,
    items,
    totales: {
      totalTrabajadores: items.length,
      totalMinutosValidados: items.reduce((s, i) => s + i.minutosValidados, 0),
      totalEstimadoCentimos: items.reduce((s, i) => s + i.importeEstimadoCentimos, 0),
      totalAutorizadoCentimos: items.reduce(
        (s, i) => s + (i.estadoLiquidacion === 'aprobado' ? i.importeAutorizadoCentimos : 0),
        0,
      ),
      totalPagadoCentimos: items.reduce((s, i) => s + i.totalPagadoCentimos, 0),
      saldoPendienteCentimos: items.reduce(
        (s, i) => s + (i.estadoLiquidacion === 'aprobado' ? i.saldoPendienteCentimos : 0),
        0,
      ),
    },
  };
}

export async function transicionarLiquidacionPersonal(
  actor: Actor,
  body: Record<string, unknown>,
  idempotencyKey: string | null,
) {
  requireAnyPermission(actor, ['asistencia.demo.revisar', 'finanzas.demo.administrar']);
  const trabajadorId = text(body.trabajadorId);
  const periodo = assertValidPeriod(body.periodo);
  const accionRaw = text(body.accion);
  const accion = accionRaw === 'revisar' || accionRaw === 'aprobar' ? accionRaw : null;
  const versionEsperada =
    typeof body.versionEsperada === 'number' ? body.versionEsperada : Number(body.versionEsperada);

  if (!trabajadorId) invalid('Trabajador requerido.', [{ campo: 'trabajadorId', mensaje: 'Requerido.' }]);
  if (!accion) invalid('Acción debe ser revisar o aprobar.', [{ campo: 'accion', mensaje: 'Inválida.' }]);
  const accionValida: 'revisar' | 'aprobar' = accion;
  if (!Number.isInteger(versionEsperada) || versionEsperada < 0) {
    invalid('versionEsperada debe ser un entero >= 0.', [{ campo: 'versionEsperada', mensaje: 'Inválida.' }]);
  }

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: '/api/v1/finanzas/pagos-personal/liquidaciones',
    idempotencyKey,
    payloadHash: hashPayload({ trabajadorId, periodo, accion: accionValida, versionEsperada }),
    execute: (db) => {
      const worker = getPersonalList(db).find((w) => w.id === trabajadorId);
      if (!worker) missing('El trabajador indicado no existe.');

      const wRows = projectAttendanceRows(db, periodo).filter((r) => r.trabajador.id === worker.id);
      const inconsistentes = wRows.filter((r) => !r.revisada && (r.duplicado || r.incompleta));
      if (inconsistentes.length > 0) {
        conflict(
          'JORNADAS_PENDIENTES',
          `Existen ${inconsistentes.length} jornada(s) incompleta(s) o duplicada(s) sin validar para ${worker.nombre}. Resuélvelas en Asistencia antes de revisar o aprobar.`,
        );
      }

      const minutosValidados = wRows.reduce((sum, r) => sum + r.minutosComputables, 0);
      if (minutosValidados <= 0) {
        conflict(
          'SIN_HORAS_VALIDADAS',
          `${worker.nombre} no tiene horas validadas en ${periodo}. Valida al menos una jornada en Asistencia.`,
        );
      }

      const importeAutorizadoCentimos =
        estimateAttendancePay(formatCentimosInput(worker.tarifaHoraCentimos), minutosValidados) ?? 0;

      const list = (db.liquidacionesPersonalDemo ??= []);
      let liq = list.find((l) => l.trabajadorId === worker.id && l.periodo === periodo);
      const currentVersion = liq?.version ?? 0;
      if (currentVersion !== versionEsperada) {
        conflict('VERSION_DESACTUALIZADA', 'La liquidación fue actualizada por otra operación. Recarga.');
      }

      const now = new Date().toISOString();
      const targetEstado = accionValida === 'revisar' ? 'revisado' : 'aprobado';
      const entry: HistorialLiquidacionDemoItem = {
        accion: accionValida,
        detalle:
          accionValida === 'revisar'
            ? `Cálculo revisado: ${minutosValidados} min × ${formatCentimosInput(worker.tarifaHoraCentimos)} S/h = ${formatCentimosInput(importeAutorizadoCentimos)} S/.`
            : `Estimación aprobada en DEMO por ${formatCentimosInput(importeAutorizadoCentimos)} S/ (${minutosValidados} min).`,
        actorId: actor.usuarioId,
        actorNombre: actor.nombre,
        fecha: now,
      };

      if (!liq) {
        const created: LiquidacionPersonalDemoRecord = {
          id: `liq-${randomUUID().slice(0, 8)}`,
          trabajadorId: worker.id,
          periodo,
          estado: targetEstado,
          minutosValidados,
          tarifaHoraCentimos: worker.tarifaHoraCentimos,
          importeAutorizadoCentimos,
          version: 1,
          actualizadoPor: actor.usuarioId,
          actualizadoPorNombre: actor.nombre,
          actualizadoEn: now,
          historial: [entry],
        };
        list.push(created);
        liq = created;
      } else {
        liq.estado = targetEstado;
        liq.minutosValidados = minutosValidados;
        liq.tarifaHoraCentimos = worker.tarifaHoraCentimos;
        liq.importeAutorizadoCentimos = importeAutorizadoCentimos;
        liq.version += 1;
        liq.actualizadoPor = actor.usuarioId;
        liq.actualizadoPorNombre = actor.nombre;
        liq.actualizadoEn = now;
        liq.historial.push(entry);
      }

      return { status: 201, data: liq };
    },
  });
}

export async function registrarPagoPersonal(
  actor: Actor,
  body: Record<string, unknown>,
  idempotencyKey: string | null,
) {
  requirePermission(actor, 'finanzas.demo.administrar');
  const trabajadorId = text(body.trabajadorId);
  const periodo = assertValidPeriod(body.periodo);
  const fechaPago = assertValidDate(body.fechaPago, 'fechaPago');
  const montoCentimos = parseDecimalToCentimos(body.monto, 'monto');
  const referencia = text(body.referencia).toUpperCase();
  const nota = text(body.nota);
  const ajusteAuditado = body.ajusteAuditado === true;
  const motivoAjuste = text(body.motivoAjuste);
  const versionEsperada =
    typeof body.versionEsperada === 'number' ? body.versionEsperada : Number(body.versionEsperada);

  if (!trabajadorId) invalid('Trabajador requerido.', [{ campo: 'trabajadorId', mensaje: 'Requerido.' }]);
  if (!referencia || referencia.length > 60) {
    invalid('Indica una referencia ficticia de pago DEMO.', [{ campo: 'referencia', mensaje: 'Requerida.' }]);
  }
  if (!Number.isInteger(versionEsperada) || versionEsperada < 1) {
    invalid('La liquidación debe estar aprobada antes de registrar pagos.', [
      { campo: 'versionEsperada', mensaje: 'Versión requerida.' },
    ]);
  }
  if (ajusteAuditado && motivoAjuste.length < 5) {
    invalid('Un ajuste auditado sobre el autorizado requiere indicar un motivo (mín. 5 caracteres).', [
      { campo: 'motivoAjuste', mensaje: 'Motivo obligatorio.' },
    ]);
  }

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: '/api/v1/finanzas/pagos-personal/pagos',
    idempotencyKey,
    payloadHash: hashPayload({
      trabajadorId,
      periodo,
      fechaPago,
      montoCentimos,
      referencia,
      ajusteAuditado,
      motivoAjuste,
      versionEsperada,
    }),
    execute: (db) => {
      const worker = getPersonalList(db).find((w) => w.id === trabajadorId);
      if (!worker) missing('El trabajador indicado no existe.');

      const liq = (db.liquidacionesPersonalDemo ?? []).find(
        (l) => l.trabajadorId === worker.id && l.periodo === periodo,
      );
      if (!liq || liq.estado !== 'aprobado') {
        conflict(
          'ESTADO_NO_PERMITE',
          'Primero aprueba la estimación del periodo antes de registrar pagos DEMO.',
        );
      }
      if (liq.version !== versionEsperada) {
        conflict('VERSION_DESACTUALIZADA', 'El estado de pagos cambió. Recarga antes de registrar.');
      }

      const pagos = (db.pagosPersonalDemo ??= []);
      const pagadoPrevio = pagos
        .filter((p) => p.liquidacionId === liq.id)
        .reduce((sum, p) => sum + p.montoCentimos, 0);

      if (pagadoPrevio + montoCentimos > liq.importeAutorizadoCentimos && !ajusteAuditado) {
        const disponible = Math.max(0, liq.importeAutorizadoCentimos - pagadoPrevio);
        conflict(
          'SALDO_INSUFICIENTE',
          `El monto supera el saldo autorizado pendiente (${formatCentimosInput(disponible)} S/). Habilita "Ajuste auditado" con motivo si deseas autorizar la diferencia.`,
        );
      }

      const now = new Date().toISOString();
      const pago: PagoPersonalDemoRecord = {
        id: `pagp-${randomUUID().slice(0, 8)}`,
        liquidacionId: liq.id,
        trabajadorId: worker.id,
        periodo,
        fechaPago,
        montoCentimos,
        referencia,
        nota: nota.slice(0, 160),
        ajusteAuditado,
        motivoAjuste: ajusteAuditado ? motivoAjuste : null,
        actorId: actor.usuarioId,
        actorNombre: actor.nombre,
        creadoEn: now,
      };
      pagos.push(pago);

      if (ajusteAuditado && pagadoPrevio + montoCentimos > liq.importeAutorizadoCentimos) {
        liq.importeAutorizadoCentimos = pagadoPrevio + montoCentimos;
      }
      liq.version += 1;
      liq.actualizadoPor = actor.usuarioId;
      liq.actualizadoPorNombre = actor.nombre;
      liq.actualizadoEn = now;
      liq.historial.push({
        accion: 'pago',
        detalle: `Pago DEMO ${referencia} por ${formatCentimosInput(montoCentimos)} S/${ajusteAuditado ? ` (Ajuste auditado: ${motivoAjuste})` : ''}.`,
        actorId: actor.usuarioId,
        actorNombre: actor.nombre,
        fecha: now,
      });

      return { status: 201, data: { pago, liquidacion: liq } };
    },
  });
}

// ---------- FINANZAS (CUENTAS POR COBRAR / PAGAR A PROVEEDORES) ----------

export async function listarMovimientosFinanzas(
  actor: Actor,
  filters: { tipo?: string; estado?: string; q?: string } = {},
) {
  requirePermission(actor, 'finanzas.demo.leer');
  const db = await readState();
  const base = getMovimientosList(db);

  const tipo = text(filters.tipo);
  const estado = text(filters.estado);
  const term = text(filters.q).toLocaleLowerCase('es-PE');

  const items = base
    .filter(
      (item) =>
        (!tipo || item.tipo === tipo) &&
        (!estado || item.estado === estado) &&
        (!term ||
          [item.tercero, item.documento, item.concepto].some((value) =>
            value.toLocaleLowerCase('es-PE').includes(term),
          )),
    )
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));

  const sumBy = (t: 'cobro' | 'pago', e: 'pendiente' | 'registrado') =>
    items.filter((i) => i.tipo === t && i.estado === e).reduce((acc, i) => acc + i.centimos, 0);

  return {
    items,
    porCobrar: sumBy('cobro', 'pendiente'),
    porPagar: sumBy('pago', 'pendiente'),
    cobrados: sumBy('cobro', 'registrado'),
    pagadosProveedores: sumBy('pago', 'registrado'),
    pendientes: items.filter((item) => item.estado === 'pendiente').length,
  };
}

export async function obtenerMovimientoFinanzas(actor: Actor, id: string) {
  requirePermission(actor, 'finanzas.demo.leer');
  const db = await readState();
  const found = getMovimientosList(db).find((item) => item.id === id);
  if (!found) missing('El movimiento financiero solicitado no existe.');
  return found;
}

export async function crearMovimientoFinanzas(
  actor: Actor,
  body: Record<string, unknown>,
  idempotencyKey: string | null,
) {
  requirePermission(actor, 'finanzas.demo.administrar');
  const tipoRaw = text(body.tipo);
  const tipo = tipoRaw === 'cobro' || tipoRaw === 'pago' ? tipoRaw : null;
  const estadoRaw = text(body.estado) || 'pendiente';
  const estado = estadoRaw === 'pendiente' || estadoRaw === 'registrado' ? estadoRaw : null;
  const tercero = text(body.tercero);
  const documento = text(body.documento).toUpperCase();
  const concepto = text(body.concepto);
  const centimos = parseDecimalToCentimos(body.importe, 'importe');
  const fecha = assertValidDate(body.fecha, 'fecha');
  const vence = assertValidDate(body.vence, 'vence');

  if (!tipo) invalid('El tipo debe ser cobro o pago.', [{ campo: 'tipo', mensaje: 'Inválido.' }]);
  if (!estado) invalid('El estado debe ser pendiente o registrado.', [{ campo: 'estado', mensaje: 'Inválido.' }]);
  if (!tercero || tercero.length > 120) {
    invalid('Indica el cliente o proveedor.', [{ campo: 'tercero', mensaje: 'Requerido.' }]);
  }
  if (!documento || documento.length > 40) {
    invalid('Indica el código de documento DEMO.', [{ campo: 'documento', mensaje: 'Requerido.' }]);
  }
  if (!concepto || concepto.length > 160) {
    invalid('Indica el concepto del movimiento.', [{ campo: 'concepto', mensaje: 'Requerido.' }]);
  }
  if (vence < fecha) {
    invalid('La fecha de vencimiento no puede ser anterior a la emisión.', [
      { campo: 'vence', mensaje: 'Vencimiento inválido.' },
    ]);
  }

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: '/api/v1/finanzas/movimientos',
    idempotencyKey,
    payloadHash: hashPayload({ tipo, estado, tercero, documento, concepto, centimos, fecha, vence }),
    execute: (db) => {
      const list = ensureMovimientosList(db);
      if (list.some((m) => m.documento.toUpperCase() === documento)) {
        conflict('DOCUMENTO_DUPLICADO', `Ya existe un movimiento registrado con documento ${documento}.`);
      }

      const now = new Date().toISOString();
      const record: MovimientoFinancieroDemoRecord = {
        id: `${tipo === 'cobro' ? 'c' : 'p'}-${randomUUID().slice(0, 6)}`,
        tipo,
        estado,
        tercero,
        documento,
        concepto,
        centimos,
        fecha,
        vence,
        version: 1,
        creadoPor: actor.usuarioId,
        creadoEn: now,
        actualizadoPor: actor.usuarioId,
        actualizadoEn: now,
        historial: [
          {
            accion: 'crear',
            detalle: `Movimiento ${tipo} creado (${documento}) por ${formatCentimosInput(centimos)} S/ en estado ${estado}.`,
            actorId: actor.usuarioId,
            actorNombre: actor.nombre,
            fecha: now,
          },
        ],
      };
      list.push(record);
      return { status: 201, data: record };
    },
  });
}

export async function actualizarMovimientoFinanzas(
  actor: Actor,
  movimientoId: string,
  body: Record<string, unknown>,
) {
  requirePermission(actor, 'finanzas.demo.administrar');
  const versionEsperada =
    typeof body.versionEsperada === 'number' ? body.versionEsperada : Number(body.versionEsperada);
  if (!Number.isInteger(versionEsperada) || versionEsperada < 1) {
    invalid('versionEsperada obligatorio.', [{ campo: 'versionEsperada', mensaje: 'Requerido.' }]);
  }

  const estadoRaw = body.estado !== undefined ? text(body.estado) : undefined;
  if (estadoRaw !== undefined && estadoRaw !== 'pendiente' && estadoRaw !== 'registrado') {
    invalid('Estado inválido.', [{ campo: 'estado', mensaje: 'Debe ser pendiente o registrado.' }]);
  }
  const tercero = body.tercero !== undefined ? text(body.tercero) : undefined;
  const concepto = body.concepto !== undefined ? text(body.concepto) : undefined;
  const centimos = body.importe !== undefined ? parseDecimalToCentimos(body.importe, 'importe') : undefined;
  const vence = body.vence !== undefined ? assertValidDate(body.vence, 'vence') : undefined;

  if (tercero !== undefined && !tercero) invalid('Tercero requerido.', [{ campo: 'tercero', mensaje: 'Requerido.' }]);
  if (concepto !== undefined && !concepto) invalid('Concepto requerido.', [{ campo: 'concepto', mensaje: 'Requerido.' }]);

  return withTransaction((db) => {
    const list = ensureMovimientosList(db);
    const mov = list.find((m) => m.id === movimientoId);
    if (!mov) missing('Movimiento financiero no encontrado.');
    if (mov.version !== versionEsperada) {
      conflict('VERSION_DESACTUALIZADA', 'El movimiento cambió. Recarga antes de guardar.');
    }

    const prevEstado = mov.estado;
    if (estadoRaw === 'pendiente' || estadoRaw === 'registrado') mov.estado = estadoRaw;
    if (tercero !== undefined) mov.tercero = tercero;
    if (concepto !== undefined) mov.concepto = concepto;
    if (centimos !== undefined) mov.centimos = centimos;
    if (vence !== undefined) mov.vence = vence;

    const now = new Date().toISOString();
    mov.version += 1;
    mov.actualizadoPor = actor.usuarioId;
    mov.actualizadoEn = now;
    mov.historial.push({
      accion: prevEstado !== mov.estado ? 'estado' : 'editar',
      detalle:
        prevEstado !== mov.estado
          ? `Estado actualizado de ${prevEstado} a ${mov.estado} (${formatCentimosInput(mov.centimos)} S/).`
          : `Datos actualizados (${mov.tercero} · ${formatCentimosInput(mov.centimos)} S/).`,
      actorId: actor.usuarioId,
      actorNombre: actor.nombre,
      fecha: now,
    });
    return mov;
  });
}
