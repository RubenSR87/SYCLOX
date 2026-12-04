import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes, randomUUID } from 'node:crypto';

const TEST_PORT = 3199;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(tmpdir(), 'syclox-developer-a-'));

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
    if (this.cookieHeader) {
      headers.set('cookie', this.cookieHeader);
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
        if (!value) {
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, value);
        }
      }
    }
    return response;
  }

  async json(urlPath, options = {}) {
    const response = await this.fetch(urlPath, options);
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    return { response, body };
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

async function runTests() {
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(TEST_PORT), '-H', '127.0.0.1'], {
    env: {
      ...process.env,
      SYCLOX_DATA_DIR: DATA_DIR,
      SYCLOX_SESSION_SECRET: randomBytes(32).toString('base64url'),
      SYCLOX_PUBLIC_ORIGIN: BASE_URL,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let serverOutput = '';
  server.stdout.on('data', (d) => {
    serverOutput += d.toString();
  });
  server.stderr.on('data', (d) => {
    serverOutput += d.toString();
  });

  try {
    await waitForServer();
    console.log('✓ Servidor Next.js iniciado en modo producción con datos temporales');

    // =========================================================================
    // A1-01: Cuentas y sesión
    // =========================================================================
    const anon = new CookieClient();
    const rootAnon = await anon.fetch('/');
    assert.equal(rootAnon.status, 307);
    assert.equal(rootAnon.headers.get('location'), '/acceso');

    const sesionAnon = await anon.json('/api/v1/sesion');
    assert.equal(sesionAnon.response.status, 401);

    // Credenciales incorrectas vs cuenta deshabilitada -> mismo error genérico 401
    const badLogin = await anon.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'interno.admin@hanex.example', password: 'WrongPassword!' }),
    });
    const disabledLogin = await anon.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'inactivo@hanex.example', password: 'Hanex2026!' }),
    });
    assert.equal(badLogin.response.status, 401);
    assert.equal(disabledLogin.response.status, 401);
    assert.equal(badLogin.body.detail, disabledLogin.body.detail);

    // Login interno completo
    const admin = new CookieClient();
    const adminLogin = await admin.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'interno.admin@hanex.example', password: 'Hanex2026!' }),
    });
    assert.equal(adminLogin.response.status, 200);
    assert.equal(adminLogin.body.session.ambito, 'interno');

    const rootAdmin = await admin.fetch('/');
    assert.equal(rootAdmin.status, 307);
    assert.equal(rootAdmin.headers.get('location'), '/modulos');

    const adminSes = await admin.json('/api/v1/sesion');
    assert.equal(adminSes.response.status, 200);
    assert.equal(adminSes.body.data.ambito, 'interno');
    assert.ok(adminSes.body.data.permisos.includes('catalogo.planos.leer'));

    // Login cliente A y cliente B
    const clienteA = new CookieClient();
    await clienteA.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'cliente.a@sierrasur.example', password: 'Hanex2026!' }),
    });
    const rootCliA = await clienteA.fetch('/');
    assert.equal(rootCliA.status, 307);
    assert.equal(rootCliA.headers.get('location'), '/portal');

    const clienteB = new CookieClient();
    await clienteB.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'cliente.b@cordillera.example', password: 'Hanex2026!' }),
    });

    // Sign-out invalida sesión
    const tempClient = new CookieClient();
    await tempClient.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'interno.admin@hanex.example', password: 'Hanex2026!' }),
    });
    const signOutRes = await tempClient.json('/api/auth/sign-out', { method: 'POST' });
    assert.equal(signOutRes.response.status, 200);
    const afterSignOut = await tempClient.json('/api/v1/sesion');
    assert.equal(afterSignOut.response.status, 401);
    console.log('✓ A1-01 Cuentas, login, redirecciones, error genérico y sign-out verificados');

    // =========================================================================
    // A1-02: Autorización y descarga privada
    // =========================================================================
    const sinPlanos = new CookieClient();
    await sinPlanos.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'consulta.sinplanos@hanex.example', password: 'Hanex2026!' }),
    });

    // Cliente no puede entrar a /inicio y personal interno no puede entrar a /portal
    const cliToInterno = await clienteA.fetch('/inicio');
    assert.equal(cliToInterno.status, 307);
    assert.equal(cliToInterno.headers.get('location'), '/portal');

    const adminToPortal = await admin.fetch('/portal');
    assert.equal(adminToPortal.status, 307);
    assert.equal(adminToPortal.headers.get('location'), '/modulos');

    // Descarga de plano con permiso -> 200 PDF + Cache-Control: private, no-store
    const planoOk = await admin.fetch('/api/v1/archivos/arq-plano-np-demo-01');
    assert.equal(planoOk.status, 200);
    assert.equal(planoOk.headers.get('cache-control'), 'private, no-store');
    assert.equal(planoOk.headers.get('content-type'), 'application/pdf');
    const pdfBytes = Buffer.from(await planoOk.arrayBuffer());
    assert.ok(pdfBytes.subarray(0, 5).toString('ascii') === '%PDF-');

    // Rol sin permiso de plano ve ficha pero recibe 403 al descargar el plano
    const planoForbidden = await sinPlanos.fetch('/api/v1/archivos/arq-plano-np-demo-01');
    assert.equal(planoForbidden.status, 403);

    // Archivo de otra empresa devuelve 404
    const crossCompanyFile = await clienteA.fetch('/api/v1/archivos/arq-sol-b1');
    assert.equal(crossCompanyFile.status, 404);
    console.log('✓ A1-02 Autorización de layouts, 401/403/404 y descarga privada verificados');

    // =========================================================================
    // A1-03: Consulta de catálogo e historial
    // =========================================================================
    const catSearch = await sinPlanos.json('/api/v1/catalogo/componentes?q=NP-DEMO-01&materialId=mat-bronce-660');
    assert.equal(catSearch.response.status, 200);
    assert.equal(catSearch.body.data.length, 1);
    assert.equal(catSearch.body.data[0].numeroParte, 'NP-DEMO-01');

    const catWrongProc = await sinPlanos.json('/api/v1/catalogo/componentes?q=NP-DEMO-01&procesoId=proc-termico');
    assert.equal(catWrongProc.response.status, 200);
    assert.equal(catWrongProc.body.data.length, 0);

    // Ficha sin permiso de plano oculta planoVigente a null pero devuelve datos técnicos
    const partSinPlano = await sinPlanos.json('/api/v1/catalogo/componentes/cmp-demo-1');
    assert.equal(partSinPlano.response.status, 200);
    assert.equal(partSinPlano.body.data.numeroParte, 'NP-DEMO-01');
    assert.equal(partSinPlano.body.data.planoVigente, null);

    // Ficha con permiso devuelve plano R1
    const partConPlano = await admin.json('/api/v1/catalogo/componentes/cmp-demo-1');
    assert.equal(partConPlano.response.status, 200);
    assert.equal(partConPlano.body.data.planoVigente.revision, 'R1');

    // Componente sin plano ni antecedentes
    const partEmpty = await admin.json('/api/v1/catalogo/componentes/cmp-demo-2');
    assert.equal(partEmpty.response.status, 200);
    assert.equal(partEmpty.body.data.planoVigente, null);
    const histEmpty = await admin.json('/api/v1/catalogo/componentes/cmp-demo-2/historial');
    assert.equal(histEmpty.response.status, 200);
    assert.equal(histEmpty.body.data.length, 0);
    console.log('✓ A1-03 Catálogo, filtros, permiso independiente de plano e historial verificados');

    // =========================================================================
    // A1-04: Listado de órdenes
    // =========================================================================
    const ordList = await admin.json('/api/v1/ordenes?estado=pendiente&prioridad=normal&desde=2026-12-01&hasta=2026-12-31');
    assert.equal(ordList.response.status, 200);
    assert.ok(ordList.body.data.some((o) => o.id === 'ord-demo-a1' && o.saldo === 50 && o.cantidad === 50));

    const ordOutOfRange = await admin.json('/api/v1/ordenes?prioridad=alta&desde=2026-12-20');
    assert.equal(ordOutOfRange.response.status, 200);
    assert.equal(ordOutOfRange.body.data.length, 0);

    // Usuario acotado a emp-demo-a no ve órdenes de emp-demo-b (ord-1052)
    const ordScoped = await sinPlanos.json('/api/v1/ordenes');
    assert.equal(ordScoped.response.status, 200);
    assert.ok(!ordScoped.body.data.some((o) => o.empresaId === 'emp-demo-b'));
    console.log('✓ A1-04 Listado de órdenes con filtros, saldo y alcance verificado');

    // =========================================================================
    // A2-01, A2-02, A2-03: Cotización, cálculo, versiones y envío a revisión
    // =========================================================================
    const calcOk = await admin.json('/api/v1/cotizaciones/calcular', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origen: { tipo: 'componente', componenteId: 'cmp-demo-1', empresaId: 'emp-demo-a' },
        datos: {
          cantidad: 12,
          moneda: 'USD',
          margenPct: '20',
          costos: [
            { clase: 'material', concepto: 'Bronce', unidad: 'ud', cantidadPorUnidad: '1', costoUnitario: '365.50' },
          ],
          supuestos: ['Prueba exacta S2'],
        },
      }),
    });
    assert.equal(calcOk.response.status, 200);
    assert.equal(calcOk.body.data.costoUnitario, '365.50');
    assert.equal(calcOk.body.data.precioUnitario, '438.60');
    assert.equal(calcOk.body.data.importeTotal, '5263.20');

    // Costo faltante genera advertencia bloqueante y precios null
    const calcMissing = await admin.json('/api/v1/cotizaciones/calcular', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origen: { tipo: 'componente', componenteId: 'cmp-demo-1', empresaId: 'emp-demo-a' },
        datos: {
          cantidad: 12,
          moneda: 'USD',
          margenPct: '20',
          costos: [
            { clase: 'material', concepto: 'Bronce', unidad: 'ud', cantidadPorUnidad: '1', costoUnitario: '100.00' },
            { clase: 'proceso', concepto: 'CNC', unidad: 'h', cantidadPorUnidad: '2', costoUnitario: null },
          ],
          supuestos: [],
        },
      }),
    });
    assert.equal(calcMissing.response.status, 200);
    assert.equal(calcMissing.body.data.importeTotal, null);
    assert.equal(calcMissing.body.data.costoParcialConocido, '100.00');
    assert.ok(calcMissing.body.data.advertencias.some((a) => a.codigo === 'COSTO_FALTANTE' && a.bloqueaAprobacion));

    // Insumo negativo devuelve 422
    const calcNeg = await admin.json('/api/v1/cotizaciones/calcular', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origen: { tipo: 'componente', componenteId: 'cmp-demo-1', empresaId: 'emp-demo-a' },
        datos: {
          cantidad: 12,
          moneda: 'USD',
          margenPct: '20',
          costos: [
            { clase: 'material', concepto: 'Bronce', unidad: 'ud', cantidadPorUnidad: '1', costoUnitario: '-10' },
          ],
          supuestos: [],
        },
      }),
    });
    assert.equal(calcNeg.response.status, 422);

    // Crear cotización v1, crear v2, conflicto 409 con base vieja, y enviar v2 a revisión
    const createdQuote = await admin.json('/api/v1/cotizaciones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origen: { tipo: 'componente', componenteId: 'cmp-demo-1', empresaId: 'emp-demo-a' },
        fechaPropuesta: '2026-12-20',
        datos: {
          cantidad: 12,
          moneda: 'USD',
          margenPct: '20',
          costos: [
            { clase: 'material', concepto: 'Bronce', unidad: 'ud', cantidadPorUnidad: '1', costoUnitario: '365.50' },
          ],
          supuestos: ['Base v1'],
        },
      }),
    });
    assert.equal(createdQuote.response.status, 201);
    const cotId = createdQuote.body.data.cotizacion.id;
    const v1Id = createdQuote.body.data.version.id;

    const createdV2 = await admin.json(`/api/v1/cotizaciones/${cotId}/versiones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        versionBaseId: v1Id,
        fechaPropuesta: '2026-12-24',
        datos: {
          cantidad: 12,
          moneda: 'USD',
          margenPct: '20',
          costos: [
            { clase: 'material', concepto: 'Bronce', unidad: 'ud', cantidadPorUnidad: '1', costoUnitario: '365.50' },
          ],
          supuestos: ['Actualizada v2'],
        },
      }),
    });
    assert.equal(createdV2.response.status, 201);
    assert.equal(createdV2.body.data.numero, 2);
    const v2Id = createdV2.body.data.id;

    // Reintentar con v1Id devuelve 409 VERSION_DESACTUALIZADA
    const staleV2 = await admin.json(`/api/v1/cotizaciones/${cotId}/versiones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        versionBaseId: v1Id,
        fechaPropuesta: '2026-12-25',
        datos: {
          cantidad: 12,
          moneda: 'USD',
          margenPct: '20',
          costos: [
            { clase: 'material', concepto: 'Bronce', unidad: 'ud', cantidadPorUnidad: '1', costoUnitario: '365.50' },
          ],
          supuestos: [],
        },
      }),
    });
    assert.equal(staleV2.response.status, 409);
    assert.equal(staleV2.body.code, 'VERSION_DESACTUALIZADA');

    // v1 sigue intacta con fecha 2026-12-20
    const getV1 = await admin.json(`/api/v1/cotizaciones/${cotId}/versiones/${v1Id}`);
    assert.equal(getV1.body.data.fechaPropuesta, '2026-12-20');

    // Envío a revisión con idempotencia + rechazo de versión desplazada
    const revKey = randomUUID();
    const sendRev1 = await admin.json(`/api/v1/cotizaciones/${cotId}/versiones/${v2Id}/envios-a-revision`, {
      method: 'POST',
      headers: { 'Idempotency-Key': revKey },
    });
    const sendRev2 = await admin.json(`/api/v1/cotizaciones/${cotId}/versiones/${v2Id}/envios-a-revision`, {
      method: 'POST',
      headers: { 'Idempotency-Key': revKey },
    });
    assert.equal(sendRev1.response.status, 201);
    assert.equal(sendRev2.response.status, 201);
    assert.equal(sendRev1.body.data.estado, 'pendiente_revision');

    const sendStale = await admin.json(`/api/v1/cotizaciones/${cotId}/versiones/${v1Id}/envios-a-revision`, {
      method: 'POST',
    });
    assert.equal(sendStale.response.status, 409);

    // Revisor encuentra la cotización en estado pendiente_revision
    const revisor = new CookieClient();
    await revisor.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'revisor.comercial@hanex.example', password: 'Hanex2026!' }),
    });
    const revList = await revisor.json('/api/v1/cotizaciones?estado=pendiente_revision');
    assert.equal(revList.response.status, 200);
    assert.ok(revList.body.data.some((c) => c.id === cotId));
    console.log('✓ A2-01, A2-02, A2-03 Cálculo, versiones, 409 y envío a revisión verificados');

    // =========================================================================
    // A3-01: Programación manual
    // =========================================================================
    const progBefore = await admin.json('/api/v1/ordenes/ord-demo-a1/programacion');
    assert.equal(progBefore.response.status, 200);
    assert.equal(progBefore.body.data.operaciones.length, 0);

    // Solape contra op-1054-2 (maq-cnc-02, usr-operario-1, 2026-12-02, turno-manana) -> 409 CONFLICTO_PROGRAMACION
    const conflictPut = await admin.json('/api/v1/ordenes/ord-demo-a1/programacion', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prioridad: 'alta',
        fechaPrevista: '2026-12-12',
        versionEsperada: progBefore.body.data.version,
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
      }),
    });
    assert.equal(conflictPut.response.status, 409);
    assert.equal(conflictPut.body.code, 'CONFLICTO_PROGRAMACION');

    // Sin permiso produccion.programar recibe 403
    const noProgPerm = await sinPlanos.json('/api/v1/ordenes/ord-demo-a1/programacion', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prioridad: 'alta',
        fechaPrevista: '2026-12-12',
        versionEsperada: progBefore.body.data.version,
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
      }),
    });
    assert.equal(noProgPerm.response.status, 403);

    // Confirmar conflicto sin motivo -> 422
    const conflictNoReason = await admin.json('/api/v1/ordenes/ord-demo-a1/programacion', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prioridad: 'alta',
        fechaPrevista: '2026-12-12',
        versionEsperada: progBefore.body.data.version,
        confirmarConflicto: true,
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
      }),
    });
    assert.equal(conflictNoReason.response.status, 422);

    // Programación sin solape -> 200 y pasa a programada
    const validPut = await admin.json('/api/v1/ordenes/ord-demo-a1/programacion', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prioridad: 'alta',
        fechaPrevista: '2026-12-12',
        versionEsperada: progBefore.body.data.version,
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
            operarioId: 'usr-operario-1',
            fecha: '2026-12-11',
            turnoId: 'turno-tarde',
          },
        ],
      }),
    });
    assert.equal(validPut.response.status, 200);
    assert.equal(validPut.body.data.estadoOrden, 'programada');
    assert.equal(validPut.body.data.operaciones.length, 2);

    // No se puede eliminar operación con avances en ord-1054 -> 409 PROGRAMACION_CON_HISTORIAL
    const prog1054 = await admin.json('/api/v1/ordenes/ord-1054/programacion');
    const removeHistOp = await admin.json('/api/v1/ordenes/ord-1054/programacion', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prioridad: 'alta',
        fechaPrevista: '2026-12-03',
        versionEsperada: prog1054.body.data.version,
        operaciones: [
          {
            id: 'op-1054-2',
            secuencia: 2,
            procesoId: 'proc-cnc',
            maquinaId: 'maq-cnc-02',
            operarioId: 'usr-operario-1',
            fecha: '2026-12-02',
            turnoId: 'turno-manana',
          },
        ],
      }),
    });
    assert.equal(removeHistOp.response.status, 409);
    assert.equal(removeHistOp.body.code, 'PROGRAMACION_CON_HISTORIAL');
    console.log('✓ A3-01 Programación, detección de solapes y protección de historial verificados');

    // =========================================================================
    // A3-02: Asignaciones, avances (31 + 9 -> 40, saldo 10) y concurrencia
    // =========================================================================
    const operario1 = new CookieClient();
    await operario1.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'operario.cnc@hanex.example', password: 'Hanex2026!' }),
    });
    const operario2 = new CookieClient();
    await operario2.json('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'operario.otro@hanex.example', password: 'Hanex2026!' }),
    });

    // Operario 2 no puede registrar en operación de Operario 1 -> 403
    const forbiddenAvance = await operario2.json('/api/v1/operaciones/op-1054-2/avances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        maquinaId: 'maq-cnc-02',
        cantidad: 5,
        duracionMin: 30,
        fechaEjecucion: '2026-11-30T11:00:00.000Z',
      }),
    });
    assert.equal(forbiddenAvance.response.status, 403);

    // Operario 1 registra 9 sobre saldo 19 (31 de 50) -> queda 40 completadas y saldo 10
    const avKey9 = randomUUID();
    const av9 = await operario1.json('/api/v1/operaciones/op-1054-2/avances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': avKey9 },
      body: JSON.stringify({
        maquinaId: 'maq-cnc-02',
        cantidad: 9,
        duracionMin: 60,
        fechaEjecucion: '2026-11-30T12:00:00.000Z',
      }),
    });
    assert.equal(av9.response.status, 201);
    assert.equal(av9.body.data.saldoOperacion, 10);
    assert.equal(av9.body.data.orden.saldo, 10);
    assert.equal(av9.body.data.orden.completadas, 40);

    // Reintento con misma clave conserva 40 y saldo 10
    const av9Retry = await operario1.json('/api/v1/operaciones/op-1054-2/avances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': avKey9 },
      body: JSON.stringify({
        maquinaId: 'maq-cnc-02',
        cantidad: 9,
        duracionMin: 60,
        fechaEjecucion: '2026-11-30T12:00:00.000Z',
      }),
    });
    assert.equal(av9Retry.response.status, 201);
    assert.equal(av9Retry.body.data.avance.id, av9.body.data.avance.id);

    // Reutilizar misma clave con datos distintos devuelve 409 CLAVE_REUTILIZADA
    const av9ConflictKey = await operario1.json('/api/v1/operaciones/op-1054-2/avances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': avKey9 },
      body: JSON.stringify({
        maquinaId: 'maq-cnc-02',
        cantidad: 8,
        duracionMin: 60,
        fechaEjecucion: '2026-11-30T12:00:00.000Z',
      }),
    });
    assert.equal(av9ConflictKey.response.status, 409);
    assert.equal(av9ConflictKey.body.code, 'CLAVE_REUTILIZADA');

    // Dos envíos simultáneos de 7 sobre saldo 10 -> uno 201 y el otro 409 SALDO_INSUFICIENTE
    const [raceA, raceB] = await Promise.all([
      operario1.json('/api/v1/operaciones/op-1054-2/avances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({
          maquinaId: 'maq-cnc-02',
          cantidad: 7,
          duracionMin: 45,
          fechaEjecucion: '2026-11-30T12:15:00.000Z',
        }),
      }),
      operario1.json('/api/v1/operaciones/op-1054-2/avances', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
        body: JSON.stringify({
          maquinaId: 'maq-cnc-02',
          cantidad: 7,
          duracionMin: 45,
          fechaEjecucion: '2026-11-30T12:16:00.000Z',
        }),
      }),
    ]);
    const statuses = [raceA.response.status, raceB.response.status].sort();
    assert.deepEqual(statuses, [201, 409]);

    // Ajuste autorizado conserva el valor original (9) y aplica 8 -> saldo final pasa a 4
    const adjustRes = await admin.json(`/api/v1/avances/${av9.body.data.avance.id}/ajustes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({
        cantidad: 8,
        motivo: 'Corrección de conteo de turno',
        versionEsperada: 1,
      }),
    });
    assert.equal(adjustRes.response.status, 201);
    assert.equal(adjustRes.body.data.avance.cantidad, 9);
    assert.equal(adjustRes.body.data.avance.cantidadEfectiva, 8);
    assert.equal(adjustRes.body.data.orden.saldo, 4);
    console.log('✓ A3-02 Avances, idempotencia, concurrencia (7 vs 7 sobre 10) y ajuste auditado verificados');

    // =========================================================================
    // A3-03: Tablero con datos operativos
    // =========================================================================
    const resumenManana = await admin.json('/api/v1/operacion/resumen?turnoId=turno-manana');
    assert.equal(resumenManana.response.status, 200);
    const op1054Resumen = resumenManana.body.data.ordenesPrioritarias.find((o) => o.id === 'ord-1054');
    assert.ok(op1054Resumen);
    assert.equal(op1054Resumen.saldo, 4);

    // Usuario acotado a emp-demo-a no ve órdenes de emp-demo-b en resumen
    const resumenScoped = await sinPlanos.json('/api/v1/operacion/resumen?turnoId=turno-tarde');
    assert.equal(resumenScoped.response.status, 200);
    assert.ok(!resumenScoped.body.data.ordenesPrioritarias.some((o) => o.empresaId === 'emp-demo-b'));
    console.log('✓ A3-03 Tablero operativo conectado a datos reales y ámbito verificado');

    // =========================================================================
    // A4-01: Solicitudes y bandeja comercial
    // =========================================================================
    const solKey = randomUUID();
    const formOk = new FormData();
    formOk.set(
      'datos',
      JSON.stringify({
        descripcion: 'Fabricación de eje especial E2E',
        cantidad: 5,
        referencia: 'REF-E2E-A',
        contacto: { email: 'cliente.a@sierrasur.example' },
      }),
    );
    formOk.append('archivos', new Blob(['%PDF-1.4\n%test\n'], { type: 'application/pdf' }), 'plano-e2e.pdf');

    const solCreate1 = await clienteA.json('/api/v1/portal/solicitudes', {
      method: 'POST',
      headers: { 'Idempotency-Key': solKey },
      body: formOk,
    });
    assert.equal(solCreate1.response.status, 201);
    const createdSolId = solCreate1.body.data.id;

    // Reintento idempotente
    const formRetry = new FormData();
    formRetry.set(
      'datos',
      JSON.stringify({
        descripcion: 'Fabricación de eje especial E2E',
        cantidad: 5,
        referencia: 'REF-E2E-A',
        contacto: { email: 'cliente.a@sierrasur.example' },
      }),
    );
    formRetry.append('archivos', new Blob(['%PDF-1.4\n%test\n'], { type: 'application/pdf' }), 'plano-e2e.pdf');
    const solCreate2 = await clienteA.json('/api/v1/portal/solicitudes', {
      method: 'POST',
      headers: { 'Idempotency-Key': solKey },
      body: formRetry,
    });
    assert.equal(solCreate2.response.status, 201);
    assert.equal(solCreate2.body.data.id, createdSolId);

    // Comercial ve el mismo registro
    const solComercial = await admin.json(`/api/v1/comercial/solicitudes/${createdSolId}`);
    assert.equal(solComercial.response.status, 200);
    assert.equal(solComercial.body.data.id, createdSolId);
    assert.equal(solComercial.body.data.adjuntos.length, 1);

    // Archivo no admitido devuelve 415
    const formBadFile = new FormData();
    formBadFile.set(
      'datos',
      JSON.stringify({
        descripcion: 'Intento con archivo ejecutable',
        cantidad: 2,
        referencia: 'REF-BAD',
      }),
    );
    formBadFile.append('archivos', new Blob(['MZ_INVALID_EXE'], { type: 'application/octet-stream' }), 'malware.exe');
    const solBad = await clienteA.json('/api/v1/portal/solicitudes', {
      method: 'POST',
      headers: { 'Idempotency-Key': randomUUID() },
      body: formBadFile,
    });
    assert.equal(solBad.response.status, 415);

    // Empresa B recibe 404 al abrir la solicitud de A
    const solCross = await clienteB.json(`/api/v1/portal/solicitudes/${createdSolId}`);
    assert.equal(solCross.response.status, 404);
    console.log('✓ A4-01 Solicitudes multipart, idempotencia, 415, bandeja comercial y 404 cruzado verificados');

    // =========================================================================
    // A4-02 & A5-01: Cotizaciones publicadas, pedidos propios, aislamiento HTML y caché
    // =========================================================================
    // Crear borrador v2 sobre cot-demo-a1 (que ya tiene v1 publicada) -> cliente sigue viendo v1
    const v2DraftOnPublished = await admin.json('/api/v1/cotizaciones/cot-demo-a1/versiones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        versionBaseId: 'ver-demo-a1-v1',
        fechaPropuesta: '2026-12-30',
        datos: {
          cantidad: 12,
          moneda: 'USD',
          margenPct: '35',
          costos: [
            { clase: 'material', concepto: 'Bronce', unidad: 'ud', cantidadPorUnidad: '1', costoUnitario: '500.00' },
          ],
          supuestos: ['Borrador v2 interno no publicado'],
        },
      }),
    });
    assert.equal(v2DraftOnPublished.response.status, 201);

    const portalPubA = await clienteA.json('/api/v1/portal/cotizaciones/cot-demo-a1');
    assert.equal(portalPubA.response.status, 200);
    assert.equal(portalPubA.body.data.versionPublicada, 1);
    assert.equal(portalPubA.body.data.importeTotal, '5263.20');
    assert.equal(portalPubA.body.data.fechaAprobada, '2026-12-14');
    // Asegurar que no filtra campos internos
    assert.equal('datos' in portalPubA.body.data, false);
    assert.equal('calculo' in portalPubA.body.data, false);
    assert.equal(portalPubA.response.headers.get('cache-control'), 'private, no-store');

    // Cotización sin publicación da 404 en portal B
    const portalUnpubB = await clienteB.json('/api/v1/portal/cotizaciones/cot-2026-0440');
    assert.equal(portalUnpubB.response.status, 404);

    // Pedido ajeno da 404
    const portalCrossOrder = await clienteB.json('/api/v1/portal/pedidos/ped-demo-a1');
    assert.equal(portalCrossOrder.response.status, 404);

    // Pedido sin fecha aprobada muestra "Pendiente de confirmación" en HTML del portal
    const portalOrderHtmlRes = await clienteB.fetch('/portal/pedidos/ped-demo-b1');
    assert.equal(portalOrderHtmlRes.status, 200);
    assert.equal(portalOrderHtmlRes.headers.get('cache-control'), 'private, no-store');
    const portalOrderHtml = await portalOrderHtmlRes.text();
    assert.ok(portalOrderHtml.includes('Pendiente de confirmación'));

    // HTML de cotización publicada no expone texto del borrador interno v2
    const portalQuoteHtmlRes = await clienteA.fetch('/portal/cotizaciones/cot-demo-a1');
    assert.equal(portalQuoteHtmlRes.status, 200);
    const portalQuoteHtml = await portalQuoteHtmlRes.text();
    assert.ok(portalQuoteHtml.includes('5,263.20'));
    assert.ok(!portalQuoteHtml.includes('Borrador v2 interno no publicado'));

    // Verificar Service Worker y manifest PWA
    const swRes = await anon.fetch('/sw.js');
    assert.equal(swRes.status, 200);
    const manifestRes = await anon.fetch('/manifest.webmanifest');
    assert.equal(manifestRes.status, 200);
    console.log('✓ A4-02 y A5-01 Portal público, inmutabilidad ante v2 borrador, cabeceras privadas y PWA verificados');

    console.log('\nALL DEVELOPER A ACCEPTANCE CHECKS PASSED');
  } finally {
    server.kill();
    await new Promise((resolve) => {
      server.once('exit', resolve);
      setTimeout(resolve, 1500);
    });
    if (fs.existsSync(DATA_DIR)) {
      fs.rmSync(DATA_DIR, { recursive: true, force: true });
    }
    if (serverOutput && process.env.DEBUG_TEST_SERVER === '1') {
      console.log(serverOutput);
    }
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
