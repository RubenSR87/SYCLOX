import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const TEST_PORT = 3219;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const TEMP_ROOT = fs.realpathSync(tmpdir());
const UNIT_DATA_DIR = fs.mkdtempSync(path.join(TEMP_ROOT, 'syclox-fin-unit-'));
const SERVER_DATA_DIR = fs.mkdtempSync(path.join(TEMP_ROOT, 'syclox-fin-srv-'));
const SESSION_SECRET = randomBytes(32).toString('base64url');

const moduleCache = new Map();
function loadTsModule(relativePath) {
  const fullPath = path.resolve(process.cwd(), relativePath);
  if (moduleCache.has(fullPath)) return moduleCache.get(fullPath).exports;

  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  moduleCache.set(fullPath, mod);

  const localRequire = (specifier) => {
    if (specifier.startsWith('@/')) {
      const resolved = path.resolve(process.cwd(), 'src', specifier.slice(2)) + '.ts';
      return loadTsModule(path.relative(process.cwd(), resolved));
    }
    if (specifier.startsWith('.')) {
      const resolved = path.resolve(path.dirname(fullPath), specifier) + '.ts';
      return loadTsModule(path.relative(process.cwd(), resolved));
    }
    return require(specifier);
  };
  const fn = new Function('exports', 'require', 'module', transpiled.outputText);
  fn(mod.exports, localRequire, mod);
  return mod.exports;
}

class CookieClient {
  constructor() {
    this.cookies = new Map();
  }

  get cookieHeader() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async fetch(urlPath, options = {}) {
    const headers = new Headers(options.headers || {});
    if (this.cookieHeader) headers.set('cookie', this.cookieHeader);
    const method = (options.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && !headers.has('origin')) {
      headers.set('origin', BASE_URL);
    }
    const response = await fetch(`${BASE_URL}${urlPath}`, {
      ...options,
      headers,
      redirect: options.redirect ?? 'manual',
    });
    const setCookies = response.headers.getSetCookie?.() ?? [];
    for (const raw of setCookies) {
      const [pair] = raw.split(';');
      const eq = pair.indexOf('=');
      if (eq > 0) {
        const name = pair.slice(0, eq).trim();
        const value = pair.slice(eq + 1).trim();
        if (!value) this.cookies.delete(name);
        else this.cookies.set(name, value);
      }
    }
    return response;
  }

  async json(urlPath, options = {}) {
    const response = await this.fetch(urlPath, options);
    const text = await response.text();
    return { response, body: text ? JSON.parse(text) : null };
  }
}

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/acceso`);
      if (res.status === 200) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Server did not start within timeout');
}

async function stopServer(server) {
  server.kill();
  await new Promise((resolve) => {
    server.once('exit', resolve);
    setTimeout(resolve, 1500);
  });
}

function startServer(dataDir) {
  return spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-p', String(TEST_PORT), '-H', '127.0.0.1'],
    {
      env: {
        ...process.env,
        SYCLOX_DATA_DIR: dataDir,
        SYCLOX_SESSION_SECRET: SESSION_SECRET,
        SYCLOX_PUBLIC_ORIGIN: BASE_URL,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
}

async function runServiceAndRbacUnitChecks() {
  process.env.SYCLOX_DATA_DIR = UNIT_DATA_DIR;
  const permMod = loadTsModule('src/server/auth/permissions.ts');
  const attendanceMod = loadTsModule('src/modules/finanzas/attendance-demo.ts');
  const finService = loadTsModule('src/modules/finanzas/admin-finance-service.ts');

  const admPerms = permMod.getPermissionsMapForProfile('administracion');
  assert.ok(admPerms.includes('finanzas.demo.leer'));
  assert.ok(admPerms.includes('finanzas.demo.administrar'));
  assert.ok(admPerms.includes('asistencia.demo.revisar'));
  assert.ok(!admPerms.includes('identidad.usuarios.leer'));
  assert.ok(!admPerms.includes('identidad.roles.administrar'));

  const ownerPerms = permMod.getPermissionsMapForProfile('propietario');
  assert.ok(ownerPerms.includes('finanzas.demo.leer'));
  assert.ok(!ownerPerms.includes('finanzas.demo.administrar'));
  assert.ok(!ownerPerms.includes('asistencia.demo.revisar'));

  // Exact integer arithmetic & rounding tests
  assert.equal(attendanceMod.estimateAttendancePay('12.50', 480), 10000);
  assert.equal(attendanceMod.estimateAttendancePay('12.50', 90), 1875);
  assert.equal(attendanceMod.estimateAttendancePay('12.34', 65), 1337);
  assert.equal(attendanceMod.estimateAttendancePay('0', 480), 0);
  assert.equal(attendanceMod.estimateAttendancePay('-1', 480), null);

  const makeActor = (id, nombre, profile) => ({
    usuarioId: id,
    nombre,
    email: `${id}@hanex.example`,
    ambito: 'interno',
    permisos: permMod.getPermissionsMapForProfile(profile),
    empresaIds: [],
  });

  const owner = makeActor('usr-javier', 'Javier (Supervisión)', 'propietario');
  const other = makeActor('usr-pcp', 'Karen PCP', 'planeamiento_pcp');

  // Propietario can read all 4 finance views, cannot mutate
  assert.ok((await finService.listarPersonalAdmin(owner)).items.length >= 2);
  assert.ok((await finService.consultarAsistenciaPeriodo(owner, '2026-12')).rows.length >= 1);
  assert.ok((await finService.listarPagosPersonalPeriodo(owner, '2026-12')).items.length >= 2);
  assert.ok((await finService.listarMovimientosFinanzas(owner)).items.length >= 4);

  for (const fn of [
    () =>
      finService.crearTrabajadorAdmin(
        owner,
        { codigo: 'DEMO-88', nombre: 'No Autorizado', cargo: 'Operario', area: 'Planta', tarifaHora: '12.00' },
        null,
      ),
    () =>
      finService.registrarMarcacionManual(
        owner,
        { trabajadorId: 'w-ana', fecha: '2026-10-20', hora: '08:00', tipo: 'entrada' },
        null,
      ),
    () =>
      finService.validarJornadaAsistencia(
        owner,
        { trabajadorId: 'w-ana', fecha: '2026-10-12', entrada: '08:00', salida: '12:00', motivo: 'Prueba' },
        null,
      ),
    () =>
      finService.transicionarLiquidacionPersonal(
        owner,
        { trabajadorId: 'w-ana', periodo: '2026-10', accion: 'revisar', versionEsperada: 0 },
        null,
      ),
    () =>
      finService.registrarPagoPersonal(
        owner,
        { trabajadorId: 'w-ana', periodo: '2026-10', fechaPago: '2026-10-15', monto: '10.00', referencia: 'R-1' },
        null,
      ),
    () =>
      finService.crearMovimientoFinanzas(
        owner,
        {
          tipo: 'cobro',
          estado: 'pendiente',
          tercero: 'Test',
          documento: 'D-01',
          concepto: 'Test',
          importe: '10.00',
          fecha: '2026-10-10',
          vence: '2026-10-20',
        },
        null,
      ),
  ]) {
    await assert.rejects(fn, (err) => err?.status === 403);
  }

  await assert.rejects(() => finService.listarPersonalAdmin(other), (err) => err?.status === 403);
  await assert.rejects(() => finService.listarMovimientosFinanzas(other), (err) => err?.status === 403);

  console.log('✓ RBAC, supervisión solo lectura de propietario y cálculo monetario exacto verificados');
}

async function runHttpPersistenceFlow() {
  const demoPassword = 'Hanex2026!';
  let server = startServer(SERVER_DATA_DIR);

  let workerId = '';
  let movId = '';

  try {
    await waitForServer();

    const jhuliana = new CookieClient();
    const jhulianaLogin = await jhuliana.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.administracion@hanex.example', password: demoPassword }),
    });
    assert.equal(jhulianaLogin.response.status, 200);

    // 1. Jhuliana has 4 finance pages but NO user administration (/administracion)
    assert.equal((await jhuliana.fetch('/administracion')).status, 403);
    assert.equal((await jhuliana.fetch('/api/v1/identidad/usuarios')).status, 403);
    for (const route of [
      '/finanzas/personal',
      '/finanzas/asistencia',
      '/finanzas/pagos-personal',
      '/finanzas',
    ]) {
      const r = await jhuliana.fetch(route);
      assert.equal(r.status, 200, `Jhuliana debe acceder a ${route}`);
    }

    // Non-finance user (planeamiento_pcp) denied everywhere in /finanzas*
    const pcp = new CookieClient();
    const pcpLogin = await pcp.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.planeamiento_pcp@hanex.example', password: demoPassword }),
    });
    assert.equal(pcpLogin.response.status, 200);
    for (const route of [
      '/finanzas/personal',
      '/finanzas/asistencia',
      '/finanzas/pagos-personal',
      '/finanzas',
      '/api/v1/finanzas/personal',
      '/api/v1/finanzas/pagos-personal',
      '/api/v1/finanzas/movimientos',
    ]) {
      assert.equal((await pcp.fetch(route)).status, 403, `PCP debe recibir 403 en ${route}`);
    }

    // 2. Personal: crear y editar trabajador DEMO sin cuenta técnica ni datos sensibles
    const createWorker = await jhuliana.json('/api/v1/finanzas/personal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        codigo: 'DEMO-09',
        nombre: 'Mateo Quispe DEMO',
        cargo: 'Soldador TIG',
        area: 'Taller Central',
        tarifaHora: '15.50',
      }),
    });
    assert.equal(createWorker.response.status, 201);
    workerId = createWorker.body.data.id;

    const editWorker = await jhuliana.json(`/api/v1/finanzas/personal/${workerId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        versionEsperada: 1,
        tarifaHora: '16.00',
      }),
    });
    assert.equal(editWorker.response.status, 200);
    assert.equal(editWorker.body.data.tarifaHoraCentimos, 1600);
    assert.equal(editWorker.body.data.version, 2);

    // Nuevo trabajador en periodo base 2026-12 no debe heredar jornadas fantasma "Incompleto"
    const cleanDecAsist = await jhuliana.json(`/api/v1/finanzas/asistencia?periodo=2026-12&trabajadorId=${workerId}`);
    assert.equal(cleanDecAsist.response.status, 200);
    assert.equal(cleanDecAsist.body.data.rows.length, 0);

    // 3. Asistencia: marcaciones manuales + detección incompleta + bloqueo 409 + validación con motivo
    const asistHtml = await (await jhuliana.fetch('/finanzas/asistencia')).text();
    assert.match(asistHtml, /Validar en DEMO/);

    for (const punch of [
      { trabajadorId: workerId, fecha: '2026-10-12', hora: '08:00', tipo: 'entrada', nota: 'Ingreso turno A' },
      { trabajadorId: workerId, fecha: '2026-10-12', hora: '12:00', tipo: 'salida', nota: 'Salida almuerzo' },
      { trabajadorId: workerId, fecha: '2026-10-13', hora: '08:00', tipo: 'entrada', nota: 'Olvidó marcar salida' },
    ]) {
      const punchRes = await jhuliana.json('/api/v1/finanzas/asistencia/marcaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify(punch),
      });
      assert.equal(punchRes.response.status, 201);
    }

    // Attempt to review payroll while 2026-10-13 is incomplete -> 409 JORNADAS_PENDIENTES
    const blockedReview = await jhuliana.json('/api/v1/finanzas/pagos-personal/liquidaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        trabajadorId: workerId,
        periodo: '2026-10',
        accion: 'revisar',
        versionEsperada: 0,
      }),
    });
    assert.equal(blockedReview.response.status, 409);
    assert.equal(blockedReview.body.code, 'JORNADAS_PENDIENTES');

    // Validate both shifts with justification
    for (const val of [
      {
        trabajadorId: workerId,
        fecha: '2026-10-12',
        entrada: '08:00',
        salida: '12:00',
        motivo: 'Jornada verificada en taller DEMO',
      },
      {
        trabajadorId: workerId,
        fecha: '2026-10-13',
        entrada: '08:00',
        salida: '12:00',
        motivo: 'Regularización de salida omitida en huellero DEMO',
      },
    ]) {
      const valRes = await jhuliana.json('/api/v1/finanzas/asistencia/validaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify(val),
      });
      assert.equal(valRes.response.status, 201);
    }

    // 4. Pagos al personal: revisar -> aprobar -> pago parcial -> rechazo sobrepago -> pago total -> ajuste auditado
    const reviewRes = await jhuliana.json('/api/v1/finanzas/pagos-personal/liquidaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        trabajadorId: workerId,
        periodo: '2026-10',
        accion: 'revisar',
        versionEsperada: 0,
      }),
    });
    assert.equal(reviewRes.response.status, 201);
    assert.equal(reviewRes.body.data.estado, 'revisado');
    assert.equal(reviewRes.body.data.importeAutorizadoCentimos, 12800); // 8h * S/ 16.00 = S/ 128.00

    const approveRes = await jhuliana.json('/api/v1/finanzas/pagos-personal/liquidaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        trabajadorId: workerId,
        periodo: '2026-10',
        accion: 'aprobar',
        versionEsperada: reviewRes.body.data.version,
      }),
    });
    assert.equal(approveRes.response.status, 201);
    assert.equal(approveRes.body.data.estado, 'aprobado');

    const pay1 = await jhuliana.json('/api/v1/finanzas/pagos-personal/pagos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        trabajadorId: workerId,
        periodo: '2026-10',
        fechaPago: '2026-10-15',
        monto: '50.00',
        referencia: 'DEMO-PAG-001',
        nota: 'Adelanto DEMO',
        versionEsperada: approveRes.body.data.version,
      }),
    });
    assert.equal(pay1.response.status, 201);

    // Overpayment without audit must return 409 SALDO_INSUFICIENTE
    const overPayBlocked = await jhuliana.json('/api/v1/finanzas/pagos-personal/pagos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        trabajadorId: workerId,
        periodo: '2026-10',
        fechaPago: '2026-10-16',
        monto: '100.00',
        referencia: 'DEMO-PAG-ERR',
        versionEsperada: pay1.body.data.liquidacion.version,
      }),
    });
    assert.equal(overPayBlocked.response.status, 409);
    assert.equal(overPayBlocked.body.code, 'SALDO_INSUFICIENTE');

    const pay2 = await jhuliana.json('/api/v1/finanzas/pagos-personal/pagos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        trabajadorId: workerId,
        periodo: '2026-10',
        fechaPago: '2026-10-16',
        monto: '78.00',
        referencia: 'DEMO-PAG-002',
        versionEsperada: pay1.body.data.liquidacion.version,
      }),
    });
    assert.equal(pay2.response.status, 201);

    const auditedExtraPay = await jhuliana.json('/api/v1/finanzas/pagos-personal/pagos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        trabajadorId: workerId,
        periodo: '2026-10',
        fechaPago: '2026-10-17',
        monto: '10.00',
        referencia: 'DEMO-PAG-003',
        ajusteAuditado: true,
        motivoAjuste: 'Bono excepcional autorizado en DEMO',
        versionEsperada: pay2.body.data.liquidacion.version,
      }),
    });
    assert.equal(auditedExtraPay.response.status, 201);

    // 5. Deactivar trabajador sin perder histórico
    const deactivate = await jhuliana.json(`/api/v1/finanzas/personal/${workerId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versionEsperada: 2, activo: false }),
    });
    assert.equal(deactivate.response.status, 200);
    assert.equal(deactivate.body.data.activo, false);

    // 6. Finanzas: filtros + compatibilidad HU16 + creación + edición/cambio estado
    const hu16FilterHtml = await (
      await jhuliana.fetch('/finanzas?tipo=pago&estado=pendiente&q=prisma')
    ).text();
    const visibleBeforeTable = hu16FilterHtml.split('</table>')[0];
    const formattedTotal = `S/\u00a0832.25`;
    const formattedTotalAscii = 'S/ 832.25';
    const countMatches =
      (visibleBeforeTable.split(formattedTotal).length - 1) +
      (visibleBeforeTable.split(formattedTotalAscii).length - 1);
    assert.equal(countMatches, 2, 'El total filtrado en /finanzas debe coincidir exactamente 2 veces antes de </table>');

    const p01Html = await (await jhuliana.fetch('/finanzas/p-01')).text();
    assert.match(p01Html, /Insumos de taller/);
    assert.equal((await jhuliana.fetch('/finanzas/no-existe')).status, 404);

    const createMov = await jhuliana.json('/api/v1/finanzas/movimientos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        tipo: 'cobro',
        estado: 'pendiente',
        tercero: 'Minera Sur DEMO',
        documento: 'F-DEMO-901',
        concepto: 'Servicio de mecanizado pesado DEMO',
        importe: '1250.50',
        fecha: '2026-10-14',
        vence: '2026-10-30',
      }),
    });
    assert.equal(createMov.response.status, 201);
    movId = createMov.body.data.id;

    const patchMov = await jhuliana.json(`/api/v1/finanzas/movimientos/${movId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        versionEsperada: 1,
        estado: 'registrado',
      }),
    });
    assert.equal(patchMov.response.status, 200);
    assert.equal(patchMov.body.data.estado, 'registrado');
    assert.equal(patchMov.body.data.historial.length, 2);

    // Restart server against the SAME SYCLOX_DATA_DIR to verify full JSON persistence
    await stopServer(server);
    server = startServer(SERVER_DATA_DIR);
    await waitForServer();

    const jhulianaRestart = new CookieClient();
    const relogin = await jhulianaRestart.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.administracion@hanex.example', password: demoPassword }),
    });
    assert.equal(relogin.response.status, 200);

    const persistedPayroll = await jhulianaRestart.json('/api/v1/finanzas/pagos-personal?periodo=2026-10');
    assert.equal(persistedPayroll.response.status, 200);
    const workerSummary = persistedPayroll.body.data.items.find((i) => i.trabajador.id === workerId);
    assert.ok(workerSummary, 'El trabajador desactivado debe conservar su historial en pagos al personal');
    assert.equal(workerSummary.trabajador.activo, false);
    assert.equal(workerSummary.minutosValidados, 480);
    assert.equal(workerSummary.totalPagadoCentimos, 13800);

    const persistedMov = await jhulianaRestart.json(`/api/v1/finanzas/movimientos/${movId}`);
    assert.equal(persistedMov.response.status, 200);
    assert.equal(persistedMov.body.data.documento, 'F-DEMO-901');
    assert.equal(persistedMov.body.data.estado, 'registrado');
    assert.equal(persistedMov.body.data.version, 2);

    console.log('✓ Flujo E2E completo de Personal, Asistencia, Pagos, Finanzas y persistencia tras reinicio verificado');
  } finally {
    await stopServer(server);
  }
}

try {
  await runServiceAndRbacUnitChecks();
  await runHttpPersistenceFlow();
  console.log('\nALL JHULIANA ADMIN & FINANZAS CHECKS PASSED');
} finally {
  fs.rmSync(UNIT_DATA_DIR, { recursive: true, force: true });
  fs.rmSync(SERVER_DATA_DIR, { recursive: true, force: true });
}
