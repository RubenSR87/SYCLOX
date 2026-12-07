import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { tmpdir } from 'node:os';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const TEST_PORT = 3201;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const TEMP_ROOT = fs.realpathSync(tmpdir());
const DATA_DIR = fs.mkdtempSync(path.join(TEMP_ROOT, 'syclox-mvp-a-'));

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

  // Permisos RBAC: propietario (Javier) global y materiales_logistica (Elsi) con ajuste de consumos
  const permMod = loadTsModule('src/server/auth/permissions.ts');
  const ownerPerms = permMod.getPermissionsMapForProfile('propietario');
  for (const requiredPerm of [
    'cotizaciones.editar',
    'cotizaciones.decidir',
    'cotizaciones.publicar',
    'comercial.solicitudes.crear',
    'ordenes.crear',
    'materiales.consumos.ajustar',
    'identidad.usuarios.leer',
    'identidad.roles.administrar',
    'finanzas.demo.leer',
    'materiales.importar',
    'produccion.instrucciones.leer',
    'produccion.instrucciones.editar',
    'produccion.instrucciones.vincular',
  ]) {
    assert.ok(ownerPerms.includes(requiredPerm), `propietario should include ${requiredPerm}`);
  }
  assert.ok(!ownerPerms.includes('finanzas.demo.administrar'), 'propietario es solo supervisión en Finanzas');
  assert.ok(!ownerPerms.includes('asistencia.demo.revisar'), 'propietario no valida asistencia DEMO');
  const matPerms = permMod.getPermissionsMapForProfile('materiales_logistica');
  assert.ok(matPerms.includes('materiales.consumos.ajustar'));
  assert.ok(matPerms.includes('materiales.importar'));
  const comPerms = permMod.getPermissionsMapForProfile('comercial');
  assert.ok(comPerms.includes('cotizaciones.publicar'));
  const admPerms = permMod.getPermissionsMapForProfile('administracion');
  assert.ok(admPerms.includes('finanzas.demo.leer'));
  assert.ok(admPerms.includes('finanzas.demo.administrar'));
  assert.ok(admPerms.includes('asistencia.demo.revisar'));
  const qaPerms = permMod.getPermissionsMapForProfile('calidad');
  assert.ok(qaPerms.includes('calidad.regularizar'), 'calidad debe incluir calidad.regularizar');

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
    assert.ok(dashHtml.includes('/produccion/recorrido?orden=OP-1054'));
    const scopedJourney = await (await scopedUser.fetch('/produccion/recorrido?orden=OP-1054')).text();
    assert.ok(scopedJourney.includes('OP-1054'));
    assert.ok(!scopedJourney.includes('Operaciones y tiempos'));
    assert.ok(!scopedJourney.includes('Calidad y recepción por lote'));
    assert.ok(!scopedJourney.includes('Recibidas internamente'));

    // Verificación rápida Fases 5, 6 y 7 (#15, #16, #19, #22)
    const demoPassword = 'Hanex2026!';
    const operario = new CookieClient();
    await operario.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'operario.cnc@hanex.example', password: demoPassword }),
    });

    // Fase 5 (#15): /produccion/planta prioriza OP-1054 y excluye OP-DEMO-A2 entregada
    const plantRes = await operario.fetch('/produccion/planta');
    assert.equal(plantRes.status, 200);
    const plantHtml = await plantRes.text();
    assert.ok(plantHtml.includes('OP-1054'));
    assert.ok(!plantHtml.includes('OP-DEMO-A2'));
    assert.ok(plantHtml.includes('/produccion/OP-1054/avances?operacion=op-1054-2'));
    assert.ok(plantHtml.includes('/api/v1/archivos/arq-plano-np-2048?operacionId=op-1054-2'));
    assert.equal((await operario.fetch('/produccion/OP-1052/avances?operacion=op-1054-2')).status, 404);
    assert.equal((await operario.fetch('/api/v1/ordenes')).status, 403);

    const quality = new CookieClient();
    const qualityLogin = await quality.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.calidad@hanex.example', password: demoPassword }),
    });
    assert.equal(qualityLogin.response.status, 200);
    assert.equal((await quality.fetch('/api/v1/ordenes')).status, 403);
    const qualityForm = await quality.fetch('/calidad/inspecciones/nueva?orden=OP-1054');
    assert.equal(qualityForm.status, 200);
    const qualityHtml = await qualityForm.text();
    assert.match(qualityHtml, /<option[^>]+value="ord-1054"[^>]*selected/);
    assert.ok(!qualityHtml.includes('value="ord-1052"'));

    // Fase 5 (#16): /produccion/OP-1054/avances y ciclo real de cronómetro + cierre op-1054-2
    assert.equal((await operario.fetch('/produccion/OP-1054/avances?operacion=op-1054-2')).status, 200);
    const startEv = await operario.json('/api/v1/operaciones/op-1054-2/eventos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({ tipo: 'inicio', versionEsperada: 1 }),
    });
    assert.equal(startEv.response.status, 201);
    assert.equal(startEv.body.data.estado, 'en_curso');

    // Opción 2: Operario reporta material consumido en operación activa hacia Materiales
    const matReportRes = await operario.json('/api/v1/operaciones/op-1054-2/materiales-reportados', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        materialId: 'mat-bronce-660',
        unidad: 'kg',
        cantidad: '1.750',
        nota: 'Barra bronce CNC',
      }),
    });
    assert.equal(matReportRes.response.status, 201);
    const matReportId = matReportRes.body.data.id;

    // Aceptar también formato con coma decimal (es-PE) desde operario en Planta
    const matCommaRes = await operario.json('/api/v1/operaciones/op-1054-2/materiales-reportados', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        materialId: 'mat-bronce-660',
        unidad: 'kg',
        cantidad: '1,25',
        nota: 'Prueba coma decimal',
      }),
    });
    assert.equal(matCommaRes.response.status, 201);
    assert.equal(matCommaRes.body.data.cantidad, '1.250');
    const matCommaReportId = matCommaRes.body.data.id;

    const finishAv = await operario.json('/api/v1/operaciones/op-1054-2/avances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        maquinaId: 'maq-cnc-02',
        cantidad: 19,
        duracionMin: 15,
        fechaEjecucion: '2026-12-04T10:30:00.000Z',
      }),
    });
    assert.equal(finishAv.response.status, 201);
    assert.equal(finishAv.body.data.saldoOperacion, 0);

    const endEv = await operario.json('/api/v1/operaciones/op-1054-2/eventos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({ tipo: 'finalizacion', versionEsperada: 2 }),
    });
    assert.equal(endEv.response.status, 201);
    assert.equal(endEv.body.data.estado, 'finalizada');

    // Fase 6: Materiales + Inspección (#19) + Liberación + Recepción parcial
    const matRes = await admin.json('/api/v1/ordenes/ord-1054/consumos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        materialId: 'mat-bronce-660',
        unidad: 'kg',
        cantidad: '0.125',
        fecha: '2026-12-04',
      }),
    });
    assert.equal(matRes.response.status, 201);

    const materiales = new CookieClient();
    const matLogin = await materiales.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'demo.materiales_logistica@hanex.example',
        password: demoPassword,
      }),
    });
    assert.equal(matLogin.response.status, 200);
    const matOpenHtml = await (await materiales.fetch('/materiales/OP-1054')).text();
    assert.ok(!matOpenHtml.includes('Ver orden'));
    assert.ok(matOpenHtml.includes('Ajustar'));
    assert.ok(matOpenHtml.includes('Contexto operativo de la orden'));
    assert.ok(matOpenHtml.includes('Barra bronce CNC'));
    const resolveReportRes = await materiales.json(
      `/api/v1/materiales/reportes/${matReportId}/resolver`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({ accion: 'confirmar', cantidad: '1.800' }),
      },
    );
    assert.equal(resolveReportRes.response.status, 201);
    assert.equal(resolveReportRes.body.data.consumo.cantidadEfectiva, '1.800');

    const discardCommaRes = await materiales.json(
      `/api/v1/materiales/reportes/${matCommaReportId}/resolver`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({ accion: 'descartar', motivo: 'Prueba de coma decimal ya cubierta' }),
      },
    );
    assert.equal(discardCommaRes.response.status, 200);
    const matAdjustRes = await materiales.json(`/api/v1/consumos/${matRes.body.data.id}/ajustes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
      },
      body: JSON.stringify({
        cantidad: '0.100',
        motivo: 'Ajuste de verificación materiales_logistica',
        versionEsperada: matRes.body.data.version,
      }),
    });
    assert.ok(matAdjustRes.response.ok, `Expected ok adjusting consumo, got ${matAdjustRes.response.status}`);
    assert.equal(matAdjustRes.body.data.consumo.cantidadEfectiva, '0.100');

    const newInspHtml = await (await admin.fetch('/calidad/inspecciones/nueva?orden=OP-1054')).text();
    assert.ok(newInspHtml.includes('OP-1054'));

    const inspRes = await admin.json('/api/v1/calidad/inspecciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        ordenId: 'ord-1054',
        componenteId: 'cmp-2048',
        fecha: '2026-12-04',
        resultado: 'conforme',
        observacion: 'Control fase 6 OK',
        loteCodigo: 'L-MVP-50',
        cantidadInspeccionada: 50,
        mediciones: [{ caracteristica: 'Ø exterior', valor: '185.00', unidad: 'mm' }],
      }),
    });
    assert.equal(inspRes.response.status, 201);

    const qaOrderHtml = await (await admin.fetch('/calidad/OP-1054')).text();
    assert.ok(qaOrderHtml.includes('L-MVP-50'));

    // Certificado de calidad desde demo.calidad (PUT + descarga privada)
    const certForm = new FormData();
    certForm.set('versionEsperada', '1');
    certForm.set('archivo', new File(['%PDF-1.7\n'], 'cert-mvp.pdf', { type: 'application/pdf' }));
    const certRes = await quality.fetch(
      `/api/v1/calidad/inspecciones/${inspRes.body.data.id}/certificado`,
      { method: 'PUT', body: certForm },
    );
    assert.equal(certRes.status, 200);
    const certBody = await certRes.json();
    assert.equal(certBody.data.certificadoEstado, 'disponible');
    const certDownload = await quality.fetch(`/api/v1/archivos/${certBody.data.certificado.id}`);
    assert.equal(certDownload.status, 200);
    assert.equal(certDownload.headers.get('cache-control'), 'private, no-store');

    // Calidad (con calidad.regularizar) puede revertir conforme -> observada y volver a conforme antes de recepción
    const revertReg = await quality.json(
      `/api/v1/calidad/inspecciones/${inspRes.body.data.id}/regularizaciones`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({
          resultado: 'observada',
          motivo: 'Revisión de prueba antes de liberar',
          versionEsperada: certBody.data.version,
        }),
      },
    );
    assert.equal(revertReg.response.status, 201);
    assert.equal(revertReg.body.data.inspeccion.resultadoEfectivo, 'observada');

    const backToConforme = await quality.json(
      `/api/v1/calidad/inspecciones/${inspRes.body.data.id}/regularizaciones`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({
          resultado: 'conforme',
          motivo: 'Confirmado conforme tras segunda medición',
          versionEsperada: revertReg.body.data.inspeccion.version,
        }),
      },
    );
    assert.equal(backToConforme.response.status, 201);

    const libRes = await quality.json(
      `/api/v1/calidad/inspecciones/${inspRes.body.data.id}/liberaciones`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({
          cantidad: 50,
          versionEsperada: backToConforme.body.data.inspeccion.version,
        }),
      },
    );
    assert.equal(libRes.response.status, 201);

    // Tras liberar el 100% de OP-1054, /calidad y /calidad/OP-1054 deben reflejar estado verde liberado (no pendiente_calidad crudo)
    const calListAfterRelease = await (await quality.fetch('/calidad')).text();
    assert.ok(calListAfterRelease.includes('Calidad liberada · Lista para Recepción'));
    assert.ok(!calListAfterRelease.includes('>pendiente_calidad<'));

    const calDetailAfterRelease = await (await quality.fetch('/calidad/OP-1054')).text();
    assert.ok(calDetailAfterRelease.includes('Calidad liberada al 100%'));
    assert.ok(calDetailAfterRelease.includes('Lote liberado (50/50 uds.)'));

    const recMeta = await admin.json('/api/v1/ordenes/ord-1054/recepciones');
    const recRes = await admin.json('/api/v1/ordenes/ord-1054/recepciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        liberacionId: libRes.body.data.liberacion.id,
        referencia: 'REC-MVP-01',
        cantidad: 50,
        versionEsperada: recMeta.body.meta.versionOrden,
      }),
    });
    assert.equal(recRes.response.status, 201);

    // En Planeamiento (/produccion), OP-1054 ya debe reflejar "Recibida · Lista para entrega" en verde
    const prodListAfterRec = await (await admin.fetch('/produccion')).text();
    assert.ok(prodListAfterRec.includes('Recibida · Lista para entrega'));

    // En Recepciones (/produccion/recepciones), OP-1054 no debe duplicarse en Pendiente calidad ni mostrar ese badge
    const recPanelResp = await materiales.fetch('/produccion/recepciones');
    assert.equal(recPanelResp.status, 200);
    const recPanelHtml = await recPanelResp.text();
    const recPanelDomHtml = recPanelHtml.replace(/<script[\s\S]*?<\/script>/g, '');
    assert.ok(recPanelDomHtml.includes('Recibida · Lista para entrega'));
    assert.ok(recPanelDomHtml.includes('Lista para confirmar entrega al cliente'));
    assert.equal(recPanelDomHtml.split('Recepcionar o consultar OP-1054').length - 1, 1);
    assert.ok(!recPanelDomHtml.includes('>Pendiente calidad<'));

    // Fase 7 (#22): /produccion/recorrido soporta selector real OP-1054 y caso sintético
    const recOpHtml = await (await admin.fetch('/produccion/recorrido?orden=OP-1054')).text();
    assert.ok(recOpHtml.includes('OP-1054'));
    assert.ok(recOpHtml.includes('PED-0136'));
    assert.ok(recOpHtml.includes('L-MVP-50'));
    assert.ok(recOpHtml.includes('Ubicación actual de la hoja viajera'));
    assert.ok(recOpHtml.includes('Recibida · Lista para entrega'));
    assert.ok(recOpHtml.includes('Recepción interna completa · Lista para entrega al cliente'));
    assert.ok(!recOpHtml.includes('>pendiente calidad<'));
    assert.ok(!recOpHtml.includes('(pendiente_calidad)'));
    assert.ok(recOpHtml.includes('route-banner'));
    assert.ok(!recOpHtml.includes('quote-total'));
    assert.ok(recOpHtml.includes('route-flow'));

    const recDemoHtml = await (await admin.fetch('/produccion/recorrido')).text();
    assert.ok(recDemoHtml.includes('PED-DEMO-A1'));

    // Handoff RBAC: Planta excluido de Planeamiento/Calidad; Dirección y Logística con acciones acotadas
    assert.equal((await operario.fetch('/produccion')).status, 403);
    assert.equal((await operario.fetch('/calidad')).status, 403);
    const direccion = new CookieClient();
    const direccionLogin = await direccion.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.direccion@hanex.example', password: demoPassword }),
    });
    assert.equal(direccionLogin.response.status, 200);
    assert.equal((await direccion.fetch('/inicio')).status, 200);
    const dirOrderHtml = await (await direccion.fetch('/produccion/OP-1054')).text();
    assert.ok(!dirOrderHtml.includes('/editar'));
    assert.ok(!dirOrderHtml.includes('/calidad/OP-1054'));

    const matHtml = await (await materiales.fetch('/materiales/OP-1054')).text();
    assert.ok(!matHtml.includes('Ver orden'));
    const recPageHtml = await (await materiales.fetch('/produccion/OP-1054/recepcion')).text();
    assert.ok(recPageHtml.includes('Guía de Remisión (PDF)'));
    assert.ok(!recPageHtml.includes('Ver calidad'));

    // Flujo Comercial: rol comercial (sin catalogo.leer) puede abrir /comercial/cotizaciones/nueva sin 403
    const comercialUser = new CookieClient();
    const comLogin = await comercialUser.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.comercial@hanex.example', password: demoPassword }),
    });
    assert.equal(comLogin.response.status, 200);
    assert.equal((await comercialUser.fetch('/comercial')).status, 200);
    assert.equal((await comercialUser.fetch('/comercial/solicitudes')).status, 200);
    assert.equal((await comercialUser.fetch('/comercial/cotizaciones/nueva')).status, 200);
    const solList = await comercialUser.json('/api/v1/comercial/solicitudes');
    const firstSolCodigo = solList.body?.items?.[0]?.codigo;
    if (firstSolCodigo) {
      const lockedQuoteHtml = await (
        await comercialUser.fetch(`/comercial/cotizaciones/nueva?solicitud=${encodeURIComponent(firstSolCodigo)}`)
      ).text();
      assert.ok(
        lockedQuoteHtml.includes('Tipo fijado automáticamente'),
        'Al entrar a cotizar desde una solicitud debe fijarse el origen',
      );
    }

    // PDFs HANEX: Boleta/Cotización y Guía de Remisión + aislamiento por empresa/ámbito
    for (const docPath of [
      '/api/v1/cotizaciones/cot-demo-a1/documentos/comprobante?tipo=boleta',
      '/api/v1/cotizaciones/cot-demo-a1/documentos/remision',
      '/api/v1/ordenes/ord-1054/documentos/remision',
    ]) {
      const pdfRes = await admin.fetch(docPath);
      assert.equal(pdfRes.status, 200, `Expected 200 for ${docPath}`);
      assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
      assert.equal(pdfRes.headers.get('cache-control'), 'private, no-store');
      const bytes = Buffer.from(await pdfRes.arrayBuffer());
      const ascii = bytes.toString('latin1');
      assert.ok(ascii.startsWith('%PDF-1.4'), `PDF header missing on ${docPath}`);
      assert.ok(ascii.includes('HANEX S.A.C.'), `HANEX header missing on ${docPath}`);
      assert.ok(ascii.trimEnd().endsWith('%%EOF'), `PDF EOF missing on ${docPath}`);
    }

    const portalQuoteHtml = await (await clientUser.fetch('/portal/cotizaciones/cot-demo-a1')).text();
    assert.ok(portalQuoteHtml.includes('/api/v1/cotizaciones/cot-demo-a1/documentos/comprobante?tipo=boleta'));
    const clientBoleta = await clientUser.fetch(
      '/api/v1/cotizaciones/cot-demo-a1/documentos/comprobante?tipo=boleta',
    );
    assert.equal(clientBoleta.status, 200);
    assert.equal(
      (await clientUser.fetch('/api/v1/cotizaciones/cot-2026-0440/documentos/comprobante')).status,
      404,
    );
    assert.equal(
      (await clientUser.fetch('/api/v1/cotizaciones/cot-demo-a1/documentos/remision')).status,
      403,
    );
    assert.equal(
      (await clientUser.fetch('/api/v1/ordenes/ord-1054/documentos/remision')).status,
      403,
    );

    // Entrega final al cliente (Elsi / Logística con ordenes.entregar) y visibilidad en Portal Cliente
    const delivRes = await materiales.json('/api/v1/ordenes/ord-1054/entregas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        fechaEntrega: '2026-12-06',
        referencia: 'GUIA-MVP-1054',
        identificacion: { tipo: 'lote', codigo: 'L-MVP-50' },
      }),
    });
    assert.equal(delivRes.response.status, 201);
    assert.equal(delivRes.body.data.orden.estado, 'entregada');

    const portalDeliveredListHtml = await (await clientUser.fetch('/portal/pedidos')).text();
    assert.ok(portalDeliveredListHtml.includes('PED-0136'));
    assert.ok(portalDeliveredListHtml.includes('Entregado'));

    const portalDeliveredDetailHtml = await (
      await clientUser.fetch('/portal/pedidos/PED-0136')
    ).text();
    assert.ok(portalDeliveredDetailHtml.includes('GUIA-MVP-1054'));

    // Posventa del portal cliente: Empresa A no debe ver reportes ni pedidos de Empresa B (PED-0127 / REP-0112)
    const portalRepListRes = await clientUser.fetch('/portal/reportes');
    assert.equal(portalRepListRes.status, 200);
    const portalRepListHtml = await portalRepListRes.text();
    assert.ok(!portalRepListHtml.includes('PED-0127'));
    assert.ok(!portalRepListHtml.includes('REP-0112'));

    const portalRepNewRes = await clientUser.fetch('/portal/reportes/nuevo');
    assert.equal(portalRepNewRes.status, 200);
    const portalRepNewHtml = await portalRepNewRes.text();
    assert.ok(!portalRepNewHtml.includes('PED-0127'));
    assert.ok(!portalRepNewHtml.includes('Simular envío'));
    assert.ok(portalRepNewHtml.includes('Registrar reporte'));

    assert.equal((await clientUser.fetch('/portal/reportes/REP-0112')).status, 404);

    // Flujo real de reportes Portal Cliente -> Posventa Interno (sin HITL)
    const portalRepIdem = randomUUID();
    const portalRepForm = new FormData();
    portalRepForm.set(
      'datos',
      JSON.stringify({
        pedidoId: 'PED-0136',
        tipo: 'incidencia',
        observacion: 'Vibración leve detectada en parada programada',
        horasUso: 120,
      }),
    );
    portalRepForm.append(
      'archivos',
      new File(
        [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])],
        'evidencia-vibracion.png',
        { type: 'image/png' },
      ),
    );
    const createdPortalRep = await clientUser.json('/api/v1/portal/reportes', {
      method: 'POST',
      headers: { 'Idempotency-Key': portalRepIdem },
      body: portalRepForm,
    });
    assert.equal(createdPortalRep.response.status, 201);
    const repId = createdPortalRep.body.data.id;
    const repCode = createdPortalRep.body.data.codigo;
    const repFileId = createdPortalRep.body.data.adjuntos[0]?.id;
    assert.ok(repCode.startsWith('REP-'));
    assert.ok(repFileId);

    // Reintento idempotente del reporte cliente
    const replayPortalRepForm = new FormData();
    replayPortalRepForm.set(
      'datos',
      JSON.stringify({
        pedidoId: 'PED-0136',
        tipo: 'incidencia',
        observacion: 'Vibración leve detectada en parada programada',
        horasUso: 120,
      }),
    );
    replayPortalRepForm.append(
      'archivos',
      new File(
        [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])],
        'evidencia-vibracion.png',
        { type: 'image/png' },
      ),
    );
    const replayPortalRep = await clientUser.json('/api/v1/portal/reportes', {
      method: 'POST',
      headers: { 'Idempotency-Key': portalRepIdem },
      body: replayPortalRepForm,
    });
    assert.equal(replayPortalRep.body.data.id, repId);
    assert.equal(replayPortalRep.body.data.codigo, repCode);

    // Cliente ve su propio reporte y adjunto
    const clientReportsAfterHtml = await (await clientUser.fetch('/portal/reportes')).text();
    assert.ok(clientReportsAfterHtml.includes(repCode));
    const clientReportDetailHtml = await (
      await clientUser.fetch(`/portal/reportes/${repCode}`)
    ).text();
    assert.ok(clientReportDetailHtml.includes('Vibración leve detectada en parada programada'));
    assert.equal((await clientUser.fetch(`/api/v1/archivos/${repFileId}`)).status, 200);

    // Javier (propietario / admin) y roles con posventa ven el reporte en /posventa y /posventa/[codigo]
    const posventaListRes = await admin.fetch('/posventa');
    assert.equal(posventaListRes.status, 200);
    const posventaListHtml = await posventaListRes.text();
    assert.ok(posventaListHtml.includes(repCode));
    assert.ok(posventaListHtml.includes('Portal cliente'));

    const posventaDetailHtml = await (await admin.fetch(`/posventa/${repCode}`)).text();
    assert.ok(posventaDetailHtml.includes('Vibración leve detectada en parada programada'));
    assert.equal((await admin.fetch(`/api/v1/archivos/${repFileId}`)).status, 200);

    // Operario sin permiso posventa recibe 403 en API de posventa
    assert.equal((await operario.fetch('/api/v1/posventa/reportes')).status, 403);

    // Javier evalúa el reporte y el texto original del cliente permanece intacto
    const evalRes = await admin.json(`/api/v1/posventa/reportes/${repId}/evaluaciones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        resultado: 'validado',
        conclusion: 'Ajuste de tolerancia verificado en lote.',
        recomendacion: 'Revisar balanceo en próxima parada.',
        versionEsperada: 1,
      }),
    });
    assert.equal(evalRes.response.status, 201);
    assert.equal(evalRes.body.data.estadoReporte, 'validado');
    assert.equal(evalRes.body.data.version, 2);

    const posventaEvaluatedHtml = await (await admin.fetch(`/posventa/${repCode}`)).text();
    assert.ok(posventaEvaluatedHtml.includes('Vibración leve detectada en parada programada'));
    assert.ok(posventaEvaluatedHtml.includes('Ajuste de tolerancia verificado en lote.'));
    assert.ok(posventaEvaluatedHtml.includes('Revisar balanceo en próxima parada.'));

    // E2E Completo: Cotizar -> Enviar a revisión -> Aprobar -> Publicar -> Cliente Acepta -> PCP (Karen) sin botón 403 emite orden -> Recepción muestra origen
    const createCotRes = await admin.json('/api/v1/cotizaciones', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
      },
      body: JSON.stringify({
        origen: { tipo: 'solicitud', solicitudId: 'sol-demo-a1' },
        fechaPropuesta: '2026-12-22',
        datos: {
          cantidad: 15,
          moneda: 'USD',
          margenPct: '20',
          costos: [
            {
              clase: 'material',
              concepto: 'Bronce SAE 660',
              unidad: 'ud',
              cantidadPorUnidad: '1',
              costoUnitario: '120.00',
            },
          ],
          supuestos: ['Prueba E2E completa'],
        },
      }),
    });
    assert.equal(createCotRes.response.status, 201);
    const e2eCot = createCotRes.body.data.cotizacion;
    const e2eVer = createCotRes.body.data.version;

    const sendRevRes = await admin.json(
      `/api/v1/cotizaciones/${e2eCot.id}/versiones/${e2eVer.id}/envios-a-revision`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': randomUUID() },
      },
    );
    assert.equal(sendRevRes.response.status, 201);

    const decideRes = await admin.json(
      `/api/v1/cotizaciones/${e2eCot.id}/versiones/${e2eVer.id}/decisiones`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': randomUUID(),
        },
        body: JSON.stringify({
          resultado: 'aprobar',
          fechaConfirmada: '2026-12-22',
          motivo: 'Aprobación E2E',
        }),
      },
    );
    assert.equal(decideRes.response.status, 201);
    assert.equal(decideRes.body.data.estado, 'aprobada');

    // Flujo comercial guiado Paso 2 -> Paso 3 + publicación directa desde perfil comercial (Cesia)
    const solListHtml = await (await comercialUser.fetch('/comercial/solicitudes')).text();
    assert.ok(solListHtml.includes('Selecciona una solicitud'), 'Paso 2 debe bloquear salto sin elegir solicitud');
    const solDetailHtml = await (await comercialUser.fetch('/comercial/solicitudes/sol-demo-a1')).text();
    assert.ok(solDetailHtml.includes('/comercial/cotizaciones?solicitud=sol-demo-a1'), 'Resumen de solicitud debe desbloquear Paso 3 filtrado');
    const quotesFilteredHtml = await (await comercialUser.fetch('/comercial/cotizaciones?solicitud=sol-demo-a1')).text();
    assert.ok(quotesFilteredHtml.includes(e2eCot.codigo), 'Paso 3 debe mostrar la cotización interna de la solicitud seleccionada');
    assert.ok(quotesFilteredHtml.includes('Publicar al cliente'), 'Paso 3 debe ofrecer publicación directa cuando está aprobada');

    const publishRes = await comercialUser.json(
      `/api/v1/cotizaciones/${e2eCot.id}/versiones/${e2eVer.id}/publicaciones`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': randomUUID() },
      },
    );
    assert.equal(publishRes.response.status, 201);

    const portalPublishedHtml = await (await clientUser.fetch(`/portal/cotizaciones/${e2eCot.id}`)).text();
    assert.ok(portalPublishedHtml.includes('Aceptar propuesta'));
    assert.ok(portalPublishedHtml.includes('/portal/pedidos'));

    const acceptPortalRes = await clientUser.json(
      `/api/v1/portal/cotizaciones/${e2eCot.id}/aceptar`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': randomUUID() },
      },
    );
    assert.equal(acceptPortalRes.response.status, 201);
    const e2ePedido = acceptPortalRes.body.data.pedido;

    const portalPedidosHtml = await (await clientUser.fetch('/portal/pedidos')).text();
    assert.ok(portalPedidosHtml.includes(e2ePedido.referencia));

    const pcpUser = new CookieClient();
    const pcpLogin = await pcpUser.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.planeamiento_pcp@hanex.example', password: demoPassword }),
    });
    assert.equal(pcpLogin.response.status, 200);
    const pcpProdHtml = await (await pcpUser.fetch('/produccion')).text();
    assert.ok(!pcpProdHtml.includes('/produccion/planta'), 'Karen/PCP no debe ver enlace 403 a planta');
    const pcpNewOrderHtml = await (await pcpUser.fetch('/produccion/nueva-orden')).text();
    assert.ok(pcpNewOrderHtml.includes(e2ePedido.referencia), 'Nueva orden debe listar el pedido aceptado por el cliente');

    const pcpPedidosRes = await pcpUser.json(`/api/v1/pedidos-aceptados?q=${encodeURIComponent(e2ePedido.referencia)}`);
    assert.equal(pcpPedidosRes.response.status, 200);
    const pedMatch = pcpPedidosRes.body.data.find((p) => p.id === e2ePedido.id);
    assert.ok(pedMatch && pedMatch.items.length === 1);

    const createOpRes = await pcpUser.json('/api/v1/ordenes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
      },
      body: JSON.stringify({
        pedidoId: pedMatch.id,
        pedidoItemId: pedMatch.items[0].id,
        componenteId: pedMatch.items[0].componenteId,
        cantidad: 15,
        fechaRequerida: '2026-12-22',
        prioridad: 'alta',
      }),
    });
    assert.equal(createOpRes.response.status, 201);
    const newOp = createOpRes.body.data;

    const recepcionesIndexHtml = await (await materiales.fetch('/produccion/recepciones')).text();
    assert.ok(recepcionesIndexHtml.includes('¿De dónde salen los lotes y saldos disponibles?'));
    assert.ok(recepcionesIndexHtml.includes(newOp.numeroOrden));

    // Flujo Finanzas + Asistencia (Jhuliana / administracion), Preparación Técnica e Importación Materiales
    const adminFinUser = new CookieClient();
    const adminFinLogin = await adminFinUser.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.administracion@hanex.example', password: demoPassword }),
    });
    assert.equal(adminFinLogin.response.status, 200);
    const finModHtml = await (await adminFinUser.fetch('/modulos')).text();
    assert.ok(finModHtml.includes('/finanzas/personal'), 'Jhuliana/administracion debe ver Personal en /modulos');
    assert.ok(finModHtml.includes('/finanzas/asistencia'), 'Jhuliana/administracion debe ver Asistencia en /modulos');
    assert.ok(finModHtml.includes('/finanzas/pagos-personal'), 'Jhuliana/administracion debe ver Pagos al personal en /modulos');
    assert.ok(finModHtml.includes('/finanzas'), 'Jhuliana/administracion debe ver Finanzas en /modulos');
    const finHtml = await (await adminFinUser.fetch('/finanzas')).text();
    assert.ok(finHtml.includes('Flujo de Administración y Finanzas'));
    assert.equal((await adminFinUser.fetch('/finanzas/personal')).status, 200);
    assert.equal((await adminFinUser.fetch('/finanzas/asistencia')).status, 200);
    assert.equal((await adminFinUser.fetch('/finanzas/pagos-personal')).status, 200);

    const prepUser = new CookieClient();
    const prepLogin = await prepUser.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.preparacion_tecnica@hanex.example', password: demoPassword }),
    });
    assert.equal(prepLogin.response.status, 200);
    const prepHtml = await (await prepUser.fetch('/preparacion')).text();
    assert.ok(prepHtml.includes('Preparación técnica'));
    const prepCatHtml = await (await prepUser.fetch('/catalogo/NP-2048')).text();
    assert.ok(
      !prepCatHtml.includes('Preparar cotización'),
      'Preparación técnica no debe ver Preparar cotización en Catálogo',
    );
    const adminCatHtml = await (await admin.fetch('/catalogo/NP-2048')).text();
    assert.ok(
      adminCatHtml.includes('Preparar cotización'),
      'Un rol con permiso comercial sí debe ver Preparar cotización en Catálogo',
    );

    const matListHtml = await (await materiales.fetch('/materiales')).text();
    assert.ok(matListHtml.includes('/materiales/importaciones'));
    assert.equal((await materiales.fetch('/materiales/importaciones')).status, 200);

    console.log('✓ Rutas SSR, aislamiento por URL directa, /modulos, HU19, certificados, PDFs, Fases 5-7 y flujo E2E completo verificados');
  } finally {
    server.kill();
    await new Promise((resolve) => {
      server.once('exit', resolve);
      setTimeout(resolve, 1500);
    });
  }
}

await runPortContractChecks();
await runBrowserRouteChecks();
console.log('\nALL NEW MVP CHECKPOINT (A1-01 to A4-02) CHECKS PASSED');
