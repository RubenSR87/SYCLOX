import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const adminEmail = 'interno.admin@hanex.example';
const technicalEmail = 'consulta.sinplanos@hanex.example';
const clientEmail = 'cliente.a@sierrasur.example';
const password = 'Hanex2026!';
const sessionPath = '/api/v1/sesion';

async function startServer(dataDir, secret) {
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [
    'node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port),
  ], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      SYCLOX_DATA_DIR: dataDir,
      SYCLOX_SESSION_SECRET: secret,
      SYCLOX_PUBLIC_ORIGIN: '',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const closed = once(child, 'close');
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
  async function stop() {
    child.kill();
    await closed;
  }
  async function request(path, { cookie, method = 'GET', data, headers } = {}) {
    return fetch(base + path, {
      method,
      headers: {
        ...(cookie && { cookie }),
        ...(method !== 'GET' && { origin: base }),
        ...(data && { 'content-type': 'application/json' }),
        ...headers,
      },
      body: data && JSON.stringify(data),
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
  }
  try {
    for (let attempt = 0; attempt < 60 && child.exitCode === null; attempt++) {
      const response = await request(sessionPath).catch(() => null);
      if (response?.status === 401) return { request, stop, base };
      await delay(250);
    }
    throw new Error(`Next.js no respondió en ${base}\n${stderr}`);
  } catch (error) {
    await stop();
    throw error;
  }
}

function signIn(server, email, candidate = password, headers) {
  return server.request('/api/auth/sign-in/email', {
    method: 'POST', data: { email, password: candidate }, headers,
  });
}

async function expectStatus(response, status) {
  assert.equal(response.status, status, `${response.url} devolvió ${response.status}`);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  return response;
}

async function login(server, email) {
  const response = await expectStatus(await signIn(server, email), 200);
  const setCookie = response.headers.get('set-cookie');
  assert.ok(setCookie);
  return { cookie: setCookie.split(';')[0], setCookie, body: await response.json() };
}

test('HU16 por HTTP con Next.js en producción y datos sintéticos aislados', async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'syclox-hu16-'));
  const stateFile = join(dataDir, 'syclox-db.json');
  const secret = randomBytes(32).toString('base64url');
  const readState = async () => JSON.parse(await readFile(stateFile, 'utf8'));
  const server = await startServer(dataDir, secret);
  let activeServer = server;
  t.after(async () => activeServer.stop());

  // Prepara un actor multirrol en la semilla privada de esta ejecución.
  await expectStatus(await signIn(server, 'semilla@hanex.example'), 401);
  const state = await readState();
  const technical = state.usuarios.find((account) => account.email === technicalEmail);
  technical.perfilesAdicionales = ['revisor_comercial', 'cliente_portal'];
  technical.permisosDenegados = ['cotizaciones.publicar'];
  await writeFile(stateFile, JSON.stringify(state));

  let admin;
  let scoped;
  let client;
  let revoked;

  await t.test('1. Inicio válido, atributos de cookie y proyección pública', async () => {
    admin = await login(server, adminEmail);
    assert.match(admin.cookie, /^syclox_session=/);
    assert.match(admin.setCookie, /; HttpOnly/i);
    assert.match(admin.setCookie, /; Secure/i);
    assert.match(admin.setCookie, /; SameSite=lax/i);
    assert.match(admin.setCookie, /; Path=\//i);
    const expires = Date.parse(/Expires=([^;]+)/i.exec(admin.setCookie)?.[1]);
    assert.ok(Math.abs(expires - Date.now() - 12 * 3600_000) < 10_000);
    const response = await expectStatus(await server.request(sessionPath, admin), 200);
    const { data } = await response.json();
    assert.deepEqual(Object.keys(data).sort(), ['ambito', 'empresa', 'permisos', 'usuario']);
    assert.deepEqual(Object.keys(data.usuario).sort(), ['id', 'nombre']);
    assert.equal(data.ambito, 'interno');
    assert.deepEqual(data, admin.body.session);
  });

  await t.test('2–3. Contraseña incorrecta, cuenta inexistente e inactiva responden igual', async () => {
    const wrong = await expectStatus(await signIn(server, adminEmail, 'incorrecta'), 401);
    const problem = await wrong.json();
    assert.equal(problem.code, 'CREDENCIALES_INVALIDAS');
    for (const email of ['no-existe@hanex.example', 'inactivo@hanex.example']) {
      const response = await expectStatus(await signIn(server, email), 401);
      assert.deepEqual(await response.json(), problem);
      assert.equal(response.headers.get('set-cookie'), null);
    }
  });

  await t.test('4. Vencimiento y deshabilitación posterior al inicio', async () => {
    const expiring = await login(server, adminEmail);
    const snapshot = await readState();
    snapshot.sesiones.at(-1).expiraEn = '2000-01-01T00:00:00.000Z';
    await writeFile(stateFile, JSON.stringify(snapshot));
    const response = await expectStatus(await server.request(sessionPath, expiring), 401);
    assert.match((await response.json()).detail, /expirado/);

    const disabled = await login(server, 'operario.otro@hanex.example');
    const updated = await readState();
    updated.usuarios.find((account) => account.email === 'operario.otro@hanex.example').habilitado = false;
    await writeFile(stateFile, JSON.stringify(updated));
    await expectStatus(await server.request(sessionPath, disabled), 401);
  });

  await t.test('5. Logout revoca la sesión y elimina la cookie', async () => {
    revoked = await login(server, adminEmail);
    const response = await expectStatus(await server.request('/api/auth/sign-out', {
      method: 'POST', cookie: revoked.cookie,
    }), 200);
    assert.match(response.headers.get('set-cookie'), /Max-Age=0/i);
    await expectStatus(await server.request(sessionPath, revoked), 401);
  });

  await t.test('6. Unión de perfiles internos con denegación y ámbito prioritarios', async () => {
    scoped = await login(server, technicalEmail);
    const { permisos } = scoped.body.session;
    assert.ok(permisos.includes('ordenes.leer'));
    assert.ok(permisos.includes('cotizaciones.revisar'));
    assert.equal(new Set(permisos).size, permisos.length);
    assert.ok(!permisos.includes('cotizaciones.publicar'));
    assert.ok(!permisos.some((permission) => permission.startsWith('portal.')));
  });

  await t.test('7–10. Permiso, recurso ajeno, cookie ausente o inválida y cliente en una escritura interna', async () => {
    client = await login(server, clientEmail);
    assert.equal(client.body.session.empresa.id, 'emp-demo-a');
    await expectStatus(await server.request('/api/v1/archivos/arq-plano-np-demo-01', scoped), 403);
    await expectStatus(await server.request('/api/v1/archivos/arq-sol-b1', client), 404);
    await expectStatus(await server.request('/api/v1/archivos/arq-sol-a1', client), 200);
    await expectStatus(await server.request(sessionPath), 401);
    await expectStatus(await server.request(sessionPath, { cookie: 'syclox_session=invalida' }), 401);
    const lastCharacter = admin.cookie.endsWith('A') ? 'B' : 'A';
    await expectStatus(await server.request(sessionPath, {
      cookie: admin.cookie.slice(0, -1) + lastCharacter,
    }), 401);
    const response = await expectStatus(await server.request('/api/v1/ordenes/ord-1054/programacion', {
      method: 'PUT', cookie: client.cookie, data: {},
    }), 403);
    assert.equal((await response.json()).code, 'ACCESO_DENEGADO');
  });

  await t.test('11. Listado, total paginado y contadores operativos respetan la empresa', async () => {
    const orderPath = '/api/v1/ordenes';
    const all = await expectStatus(await server.request(orderPath, admin), 200);
    const { data: orders } = await all.json();
    assert.ok(orders.some((order) => order.empresaId === 'emp-demo-b'));
    const visible = orders.filter((order) => order.empresaId === 'emp-demo-a');
    assert.ok(visible.length > 1);
    const list = await expectStatus(await server.request(orderPath + '?limite=1', scoped), 200);
    const { data, meta } = await list.json();
    assert.equal(data.length, 1);
    assert.equal(data[0].empresaId, 'emp-demo-a');
    assert.equal(meta.total, visible.length);
    const summary = await expectStatus(await server.request('/api/v1/operacion/resumen', scoped), 200);
    const { data: dashboard } = await summary.json();
    assert.equal(dashboard.totalesPorEstado.activas, visible.filter((order) => order.estado !== 'entregada').length);
    for (const { id, cantidad } of dashboard.etapas) {
      assert.equal(cantidad, visible.filter((order) => order.estado === id).length);
    }
  });

  await t.test('Entrada por ámbito, módulos por capacidad y denegación de páginas', async () => {
    const operator = await login(server, 'operario.cnc@hanex.example');
    const reviewer = await login(server, 'revisor.comercial@hanex.example');
    for (const path of ['/', '/acceso', '/portal']) {
      for (const actor of [admin, scoped, operator, reviewer]) {
        const response = await server.request(path, actor);
        assert.equal(response.status, 307);
        assert.equal(response.headers.get('location'), '/modulos');
      }
    }
    for (const path of ['/', '/acceso', '/modulos', '/inicio']) {
      const response = await server.request(path, client);
      assert.equal(response.status, 307);
      assert.equal(response.headers.get('location'), '/portal');
    }
    assert.equal((await server.request('/portal', client)).status, 200);
    for (const path of ['/modulos', '/inicio', '/calidad', '/produccion/planta']) {
      const response = await server.request(path);
      assert.equal(response.status, 307);
      assert.equal(response.headers.get('location'), '/acceso');
    }
    const cases = [
      [admin, ['/inicio', '/calidad', '/produccion/planta', '/comercial'], ['/administracion']],
      [operator, ['/inicio', '/calidad', '/materiales', '/produccion/planta'], ['/comercial', '/posventa']],
      [scoped, ['/inicio', '/catalogo', '/comercial'], ['/produccion/planta', '/calidad', '/materiales', '/posventa']],
      [reviewer, ['/comercial', '/catalogo'], ['/inicio', '/produccion', '/calidad']],
    ];
    for (const [actor, visible, hidden] of cases) {
      const response = await server.request('/modulos', actor);
      assert.equal(response.status, 200);
      const html = await response.text();
      const moduleNav = html.match(/<nav[^>]*aria-label="Módulos de SYCLOX"[^>]*>(.*?)<\/nav>/s)?.[1];
      assert.ok(moduleNav);
      for (const path of visible) {
        assert.ok(moduleNav.includes(`href="${path}"`), `Falta la tarjeta ${path}`);
      }
      for (const path of hidden) {
        assert.ok(!html.includes(`href="${path}"`), `Enlace no autorizado ${path}`);
        assert.equal((await server.request(path, actor)).status, 403, path);
      }
    }
    assert.equal((await server.request('/inicio', admin)).status, 200);
    assert.equal((await server.request('/produccion/planta', operator)).status, 200);
    assert.equal((await server.request('/calidad/inspecciones/nueva', operator)).status, 403);
    assert.equal((await server.request('/comercial/cotizaciones/nueva', reviewer)).status, 403);
    const signedOut = await server.request('/modulos', revoked);
    assert.equal(signedOut.status, 307);
    assert.equal(signedOut.headers.get('location'), '/acceso');
  });

  await t.test('Origen de escrituras, incluidos esquema distinto y solicitudes de navegador sin origen', async () => {
    for (const headers of [
      { origin: 'https://otro.example' },
      { origin: server.base.replace('http:', 'https:') },
      { origin: 'null' },
    ]) {
      await expectStatus(await signIn(server, adminEmail, password, headers), 403);
    }
    const response = await fetch(server.base + '/api/auth/sign-out', {
      method: 'POST', headers: { 'sec-fetch-site': 'cross-site', cookie: admin.cookie },
    });
    await expectStatus(response, 403);
    await expectStatus(await server.request(sessionPath, admin), 200);
  });

  await t.test('12. La sesión vigente y la revocación sobreviven al reinicio', async () => {
    assert.ok(revoked?.cookie);
    await server.stop();
    activeServer = await startServer(dataDir, secret);
    await expectStatus(await activeServer.request(sessionPath, admin), 200);
    await expectStatus(await activeServer.request(sessionPath, revoked), 401);
  });

  await t.test('Producción rechaza iniciar sesión sin un secreto configurado', async () => {
    const missingSecret = await startServer(dataDir, '');
    try {
      const previous = (await readState()).sesiones.length;
      for (const email of [adminEmail, 'no-existe@hanex.example']) {
        const response = await expectStatus(await signIn(missingSecret, email), 500);
        assert.equal(response.headers.get('set-cookie'), null);
      }
      assert.equal((await readState()).sesiones.length, previous);
    } finally {
      await missingSecret.stop();
    }
  });
});
