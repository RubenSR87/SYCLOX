import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const TEST_PORT = 3201;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const DATA_DIR = path.resolve(process.cwd(), '.data-test-mvp');

if (fs.existsSync(DATA_DIR)) {
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}

function loadTsModule(relativePath) {
  const fullPath = path.resolve(process.cwd(), relativePath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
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

async function runPortContractChecks() {
  // 1. A1-01 SessionPort (interno_multirrol, sesion_vencida, cliente)
  const sessionMod = loadTsModule('src/modules/identidad/session-port.ts');
  const sMulti = sessionMod.createSyntheticSessionPort('interno_multirrol');
  const resMulti = await sMulti.getSession();
  assert.equal(resMulti.ok, true);
  assert.equal(resMulti.data.ambito, 'interno');
  assert.equal(sessionMod.canAccessInternalHref('/produccion', resMulti.data.permisos), true);
  assert.equal(sessionMod.canAccessInternalHref('/comercial', resMulti.data.permisos), false);

  const sExpired = sessionMod.createSyntheticSessionPort('sesion_vencida');
  const resExpired = await sExpired.getSession();
  assert.equal(resExpired.ok, false);
  assert.equal(resExpired.status, 401);

  const sClient = sessionMod.createSyntheticSessionPort('cliente');
  const resClient = await sClient.getSession();
  assert.equal(resClient.ok, true);
  assert.equal(resClient.data.ambito, 'cliente');

  // 2. A1-02 OrdersPort (50 uds, idempotency, saldo insuficiente, editar solo pendiente, versión obsoleta)
  const ordersMod = loadTsModule('src/modules/produccion/orders-port.ts');
  const ordPort = ordersMod.createSyntheticOrdersPort({ allowedEmpresaIds: ['emp-demo-a'] });

  const refs = await ordPort.listarReferenciasAceptadas();
  assert.equal(refs.ok, true);
  assert.equal(refs.data.length, 1);
  assert.equal(refs.data[0].items[0].saldoParaOrden, 50);

  // Acceso ajeno bloqueado
  const alienOrder = await ordPort.obtenerOrden('ord-1052');
  assert.equal(alienOrder.ok, false);
  assert.equal(alienOrder.status, 404);

  // Exceder saldo disponible devuelve 409 SALDO_INSUFICIENTE
  const overOrder = await ordPort.crearOrden(
    {
      pedidoId: 'ped-demo-a1',
      pedidoItemId: 'item-demo-a1',
      componenteId: 'cmp-demo-1',
      cantidad: 55,
      fechaRequerida: '2026-12-14',
    },
    randomUUID(),
  );
  assert.equal(overOrder.ok, false);
  assert.equal(overOrder.code, 'SALDO_INSUFICIENTE');

  // Crear 50 piezas con idempotencia
  const ordKey = randomUUID();
  const created1 = await ordPort.crearOrden(
    {
      pedidoId: 'ped-demo-a1',
      pedidoItemId: 'item-demo-a1',
      componenteId: 'cmp-demo-1',
      cantidad: 50,
      fechaRequerida: '2026-12-14',
    },
    ordKey,
  );
  const created2 = await ordPort.crearOrden(
    {
      pedidoId: 'ped-demo-a1',
      pedidoItemId: 'item-demo-a1',
      componenteId: 'cmp-demo-1',
      cantidad: 50,
      fechaRequerida: '2026-12-14',
    },
    ordKey,
  );
  assert.equal(created1.ok, true);
  assert.equal(created1.data.saldo, 50);
  assert.equal(created2.data.id, created1.data.id);

  // Editar pendiente + versión obsoleta
  const edited = await ordPort.editarOrden(created1.data.id, {
    prioridad: 'alta',
    versionEsperada: 1,
  });
  assert.equal(edited.ok, true);
  assert.equal(edited.data.version, 2);

  const staleEdit = await ordPort.editarOrden(created1.data.id, {
    prioridad: 'normal',
    versionEsperada: 1,
  });
  assert.equal(staleEdit.ok, false);
  assert.equal(staleEdit.code, 'VERSION_DESACTUALIZADA');

  // 3. A2-01 SchedulePort (agenda vacía, 2 ops, solape 409, versión obsoleta conserva plan)
  const schedMod = loadTsModule('src/modules/produccion/schedule-port.ts');
  const schedPort = schedMod.createSyntheticSchedulePort();
  const emptySched = await schedPort.obtenerProgramacion('ord-demo-a1');
  assert.equal(emptySched.data.operaciones.length, 0);

  const overlapRes = await schedPort.guardarProgramacion('ord-demo-a1', {
    prioridad: 'alta',
    fechaPrevista: '2026-12-14',
    versionEsperada: 1,
    operaciones: [
      {
        secuencia: 1,
        procesoId: 'proc-cnc',
        maquinaId: 'maq-cnc-02',
        operarioId: 'usr-operario-1',
        fecha: '2026-12-02',
        turnoId: 'turno-manana',
      },
    ],
  });
  assert.equal(overlapRes.ok, false);
  assert.equal(overlapRes.code, 'CONFLICTO_PROGRAMACION');

  const validSched = await schedPort.guardarProgramacion('ord-demo-a1', {
    prioridad: 'alta',
    fechaPrevista: '2026-12-14',
    versionEsperada: 1,
    operaciones: [
      {
        secuencia: 1,
        procesoId: 'proc-corte',
        maquinaId: 'maq-cnc-01',
        operarioId: 'usr-operario-1',
        fecha: '2026-12-10',
        turnoId: 'turno-manana',
      },
      {
        secuencia: 2,
        procesoId: 'proc-cnc',
        maquinaId: 'maq-cnc-02',
        operarioId: 'usr-operario-2',
        fecha: '2026-12-11',
        turnoId: 'turno-tarde',
      },
    ],
  });
  assert.equal(validSched.ok, true);
  assert.equal(validSched.data.operaciones.length, 2);

  // 4. A2-02 ExecutionPort (inicio, pausa, reanudación, tiempo efectivo sin pausas, avance 31->40, fin bloqueado con saldo)
  const execMod = loadTsModule('src/modules/produccion/execution-port.ts');
  const execAlien = execMod.createSyntheticExecutionPort({ actorId: 'usr-operario-2' });
  const alienStart = await execAlien.registrarEvento(
    'op-1054-2',
    { tipo: 'inicio', versionEsperada: 1 },
    randomUUID(),
  );
  assert.equal(alienStart.ok, false);
  assert.equal(alienStart.status, 403);

  const execPort = execMod.createSyntheticExecutionPort({
    actorId: 'usr-operario-1',
    initialCompleted: 31,
    initialObjective: 50,
  });
  const ev1 = await execPort.registrarEvento('op-1054-2', { tipo: 'inicio', versionEsperada: 1 }, randomUUID());
  assert.equal(ev1.ok, true);
  assert.equal(ev1.data.estado, 'en_curso');

  const ev2 = await execPort.registrarEvento('op-1054-2', { tipo: 'pausa', versionEsperada: 2 }, randomUUID());
  assert.equal(ev2.ok, true);
  assert.equal(ev2.data.estado, 'pausada');
  assert.equal(ev2.data.tiempoEfectivoMin, 15);

  const ev3 = await execPort.registrarEvento('op-1054-2', { tipo: 'reanudacion', versionEsperada: 3 }, randomUUID());
  assert.equal(ev3.ok, true);
  assert.equal(ev3.data.estado, 'en_curso');

  // Avance 31 -> 40 (9 uds) con idempotencia
  const avKey = randomUUID();
  const av1 = await execPort.registrarAvance(
    'op-1054-2',
    { maquinaId: 'maq-cnc-02', cantidad: 9, fechaEjecucion: '2026-12-04T11:00:00.000Z' },
    avKey,
  );
  const av2 = await execPort.registrarAvance(
    'op-1054-2',
    { maquinaId: 'maq-cnc-02', cantidad: 9, fechaEjecucion: '2026-12-04T11:00:00.000Z' },
    avKey,
  );
  assert.equal(av1.ok, true);
  assert.equal(av1.data.saldoOperacion, 10);
  assert.equal(av2.data.avance.id, av1.data.avance.id);

  // Finalizar con saldo 10 debe fallar con 409 ESTADO_NO_PERMITE
  const badFinish = await execPort.registrarEvento(
    'op-1054-2',
    { tipo: 'finalizacion', versionEsperada: 4 },
    randomUUID(),
  );
  assert.equal(badFinish.ok, false);
  assert.equal(badFinish.code, 'ESTADO_NO_PERMITE');

  // Completar saldo 10 y finalizar -> tiempo efectivo excluye la pausa de 15 min
  const avRest = await execPort.registrarAvance(
    'op-1054-2',
    { maquinaId: 'maq-cnc-02', cantidad: 10, fechaEjecucion: '2026-12-04T11:20:00.000Z' },
    randomUUID(),
  );
  assert.equal(avRest.data.saldoOperacion, 0);
  const okFinish = await execPort.registrarEvento(
    'op-1054-2',
    { tipo: 'finalizacion', versionEsperada: 4 },
    randomUUID(),
  );
  assert.equal(okFinish.ok, true);
  assert.equal(okFinish.data.estado, 'finalizada');
  assert.equal(okFinish.data.tiempoEfectivoMin, 30);

  // 5. A3-01 QualityPort & ReceptionPort (40 liberadas, 20 recibidas, 10 bloqueadas, duplicado 409)
  const qualMod = loadTsModule('src/modules/calidad/quality-port.ts');
  const { qualityPort, receptionPort } = qualMod.createSyntheticQualityAndReceptionPorts();

  const recInitial = await receptionPort.listarRecepciones('ord-1054');
  assert.equal(recInitial.ok, true);
  assert.equal(recInitial.data.lotes[0].liberadas, 40);
  assert.equal(recInitial.data.lotes[0].recibidas, 20);
  assert.equal(recInitial.data.lotes[0].disponibles, 20);
  assert.equal(recInitial.data.lotes[1].bloqueado, true);

  // Intentar recibir lote bloqueado -> 409 CALIDAD_BLOQUEA_RECEPCION
  const blockedRec = await receptionPort.registrarRecepcion(
    'ord-1054',
    {
      liberacionId: recInitial.data.lotes[1].liberacionId,
      cantidad: 5,
      referencia: 'REC-BLOCKED-1',
      versionEsperada: recInitial.data.versionOrden,
    },
    randomUUID(),
  );
  assert.equal(blockedRec.ok, false);
  assert.equal(blockedRec.code, 'CALIDAD_BLOQUEA_RECEPCION');

  // Referencia duplicada con distinta clave -> 409 RECEPCION_DUPLICADA
  const dupRec = await receptionPort.registrarRecepcion(
    'ord-1054',
    {
      liberacionId: 'lib-demo-l1',
      cantidad: 5,
      referencia: 'rec-int-001',
      versionEsperada: recInitial.data.versionOrden,
    },
    randomUUID(),
  );
  assert.equal(dupRec.ok, false);
  assert.equal(dupRec.code, 'RECEPCION_DUPLICADA');

  // Recepción parcial válida de 10 sobre 20 disponibles -> quedan 10 disponibles
  const okRec = await receptionPort.registrarRecepcion(
    'ord-1054',
    {
      liberacionId: 'lib-demo-l1',
      cantidad: 10,
      referencia: 'REC-INT-002',
      versionEsperada: recInitial.data.versionOrden,
    },
    randomUUID(),
  );
  assert.equal(okRec.ok, true);
  const recAfter = await receptionPort.listarRecepciones('ord-1054');
  assert.equal(recAfter.data.lotes[0].disponibles, 10);

  // Regularizar lote bloqueado preserva el resultado original "no_conforme"
  const regRes = await qualityPort.regularizarInspeccion(
    'insp-demo-l2',
    { resultado: 'conforme', motivo: 'Retrabajo y verificación aprobada', versionEsperada: 1 },
    randomUUID(),
  );
  assert.equal(regRes.ok, true);
  assert.equal(regRes.data.inspeccion.resultado, 'no_conforme');
  assert.equal(regRes.data.inspeccion.resultadoEfectivo, 'conforme');

  // 6. A3-02 MaterialsPort (3.500 kg, 2 m, ajuste a 3.000 conserva 3.500 original, orden cerrada 409)
  const matMod = loadTsModule('src/modules/materiales/materials-port.ts');
  const matPort = matMod.createSyntheticMaterialsPort();
  const matList = await matPort.listarConsumos('ord-1054');
  assert.equal(matList.data.totales[0].registrado, '3.500');
  assert.equal(matList.data.totales[1].registrado, '2.000');

  const matAdj = await matPort.ajustarConsumo(
    'cons-demo-1',
    { cantidad: '3.000', motivo: 'Merma recuperada', versionEsperada: 1 },
    randomUUID(),
  );
  assert.equal(matAdj.ok, true);
  assert.equal(matAdj.data.consumo.cantidad, '3.500');
  assert.equal(matAdj.data.consumo.cantidadEfectiva, '3.000');

  const matAfter = await matPort.listarConsumos('ord-1054');
  assert.equal(matAfter.data.totales[0].registrado, '3.000');
  assert.equal(matAfter.data.totales[1].registrado, '2.000');

  const matClosed = matMod.createSyntheticMaterialsPort({ ordenCerrada: true });
  const matClosedWrite = await matClosed.registrarConsumo(
    'ord-demo-a2',
    { materialId: 'mat-bronce-660', unidad: 'kg', cantidad: '1.000', fecha: '2026-12-04' },
    randomUUID(),
  );
  assert.equal(matClosedWrite.ok, false);
  assert.equal(matClosedWrite.code, 'ESTADO_NO_PERMITE');

  // 7. A4-01 DashboardPort (vacío y 50 procesadas / 40 liberadas / 20 recibidas)
  const dashMod = loadTsModule('src/modules/inicio/dashboard-port.ts');
  const dEmpty = await dashMod.createSyntheticDashboardPort('vacio').obtenerResumen();
  assert.equal(dEmpty.data.piezasResumen.procesadas, 0);
  const dFull = await dashMod.createSyntheticDashboardPort('operativo_50_40_20').obtenerResumen();
  assert.equal(dFull.data.piezasResumen.procesadas, 50);
  assert.equal(dFull.data.piezasResumen.liberadas, 40);
  assert.equal(dFull.data.piezasResumen.recibidas, 20);

  console.log('✓ Contratos y adaptadores sintéticos A1-01 a A4-01 verificados');
}

async function runBrowserRouteChecks() {
  const server = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-p', String(TEST_PORT), '-H', '127.0.0.1'],
    {
      env: {
        ...process.env,
        SYCLOX_DATA_DIR: DATA_DIR,
        SYCLOX_SESSION_SECRET: randomBytes(32).toString('base64url'),
        SYCLOX_PUBLIC_ORIGIN: BASE_URL,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  try {
    await waitForServer();

    const admin = new CookieClient();
    await admin.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'interno.admin@hanex.example', password: 'Hanex2026!' }),
    });

    const scopedUser = new CookieClient();
    await scopedUser.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'consulta.sinplanos@hanex.example', password: 'Hanex2026!' }),
    });

    const clientUser = new CookieClient();
    await clientUser.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'cliente.a@sierrasur.example', password: 'Hanex2026!' }),
    });

    // A1-01: /modulos filtrado por capacidades y con Cache-Control: private, no-store
    const modRes = await scopedUser.fetch('/modulos');
    assert.equal(modRes.status, 200);
    assert.equal(modRes.headers.get('cache-control'), 'private, no-store');
    const modHtml = await modRes.text();
    assert.ok(modHtml.includes('/produccion'));
    assert.ok(!modHtml.includes('href="/calidad"'));
    assert.ok(!modHtml.includes('href="/materiales"'));

    // Cliente queda excluido de /modulos
    const cliMod = await clientUser.fetch('/modulos');
    assert.equal(cliMod.status, 307);
    assert.equal(cliMod.headers.get('location'), '/portal');

    // A1-02: rutas reales de órdenes y aislamiento por URL directa
    for (const route of [
      '/produccion',
      '/produccion/nueva-orden',
      '/produccion/OP-DEMO-A1',
      '/produccion/OP-DEMO-A1/editar',
      '/produccion/OP-1054/recepcion',
      '/calidad',
      '/calidad/inspecciones/nueva',
      '/calidad/OP-1054',
      '/materiales',
      '/materiales/OP-1054',
      '/inicio',
      '/produccion/recorrido',
    ]) {
      const r = await admin.fetch(route);
      assert.equal(r.status, 200, `Expected 200 for ${route}, got ${r.status}`);
    }

    // Acceso ajeno por URL directa (ord-1052 / OP-1052 pertenece a emp-demo-b)
    const alienDetail = await scopedUser.fetch('/produccion/OP-1052');
    assert.equal(alienDetail.status, 404);
    // Sin permiso produccion.recepciones.leer devuelve 403
    const forbiddenRec = await scopedUser.fetch('/produccion/OP-1052/recepcion');
    assert.equal(forbiddenRec.status, 403);

    // A4-01: Dashboard contiene el balance transversal de piezas HU19
    const dashHtml = await (await admin.fetch('/inicio')).text();
    assert.ok(dashHtml.includes('Balance transversal de piezas (HU19)'));

    console.log('✓ Rutas SSR, aislamiento por URL directa, /modulos y HU19 verificados');
  } finally {
    server.kill();
    await new Promise((resolve) => {
      server.once('exit', resolve);
      setTimeout(resolve, 1500);
    });
    if (fs.existsSync(DATA_DIR)) {
      fs.rmSync(DATA_DIR, { recursive: true, force: true });
    }
  }
}

await runPortContractChecks();
await runBrowserRouteChecks();
console.log('\nALL NEW MVP CHECKPOINT (A1-01 to A4-02) CHECKS PASSED');
