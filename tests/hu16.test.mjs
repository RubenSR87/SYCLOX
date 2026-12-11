import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { cp, mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises';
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

async function startServer(dataDir, secret, demoPassword) {
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  let cwd = process.cwd();
  if (demoPassword) {
    cwd = await mkdtemp(join(tmpdir(), 'syclox-dev-project-'));
    await Promise.all([
      ...['src', 'public', 'package.json', 'next.config.ts', 'tsconfig.json'].map((entry) =>
        cp(entry, join(cwd, entry), { recursive: true })),
      symlink(join(process.cwd(), 'node_modules'), join(cwd, 'node_modules'), 'junction'),
    ]);
  }
  const child = spawn(process.execPath, [
    'node_modules/next/dist/bin/next', demoPassword ? 'dev' : 'start', '-H', '127.0.0.1', '-p', String(port),
    ...(demoPassword ? ['--webpack'] : []),
  ], {
    cwd,
    env: {
      ...process.env,
      NODE_ENV: demoPassword ? 'development' : 'production',
      SYCLOX_DEMO_PASSWORD: demoPassword ?? '',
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
      signal: AbortSignal.timeout(demoPassword ? 45_000 : 5_000),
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

async function login(server, email, candidate = password) {
  const response = await expectStatus(await signIn(server, email, candidate), 200);
  const setCookie = response.headers.get('set-cookie');
  assert.ok(setCookie);
  return { cookie: setCookie.split(';')[0], setCookie, body: await response.json() };
}

test('HU16 por HTTP con Next.js en producción y datos sintéticos aislados', async (t) => {
  const dataDir = await mkdtemp(join(tmpdir(), 'syclox-hu16-'));
  const stateFile = join(dataDir, 'syclox-db.json');
  const secret = randomBytes(32).toString('base64url');
  const namedPassword = randomBytes(24).toString('base64url');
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
      [operator, ['/produccion/planta'], ['/inicio', '/catalogo', '/produccion', '/calidad', '/materiales', '/produccion/recepciones', '/comercial', '/posventa']],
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
    assert.equal((await server.request('/produccion/OP-1054/avances', operator)).status, 200);
    assert.equal((await server.request('/produccion/OP-DEMO-A1/avances', operator)).status, 404);
    assert.equal((await server.request('/api/v1/ordenes', operator)).status, 403);
    assert.equal((await server.request('/api/v1/ordenes/ord-demo-a1/programacion', operator)).status, 403);
    assert.equal((await server.request('/api/v1/archivos/arq-plano-np-2048?operacionId=op-1054-2', operator)).status, 200);
    assert.equal((await server.request('/api/v1/archivos/arq-plano-np-demo-01?operacionId=op-1054-2', operator)).status, 404);
    assert.equal((await server.request('/api/v1/archivos/arq-plano-np-2048', operator)).status, 403);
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

  await t.test('HU04: saldo, concurrencia, reintentos, versión y persistencia', async () => {
    const snapshot = await readState();
    const pedido = snapshot.pedidosAceptados[0];
    snapshot.pedidosAceptados.push({
      ...pedido, id: 'pedido-hu04', referencia: 'REF-HU04',
      items: [{ ...pedido.items[0], id: 'item-hu04', cantidad: 50 }],
    });
    await writeFile(stateFile, JSON.stringify(snapshot));
    const request = (path, options = {}) => activeServer.request('/api/v1' + path, { cookie: admin.cookie, ...options });
    const create = (cantidad, key, extra = {}, cookie = admin.cookie) => request('/ordenes', {
      method: 'POST', cookie, headers: { 'idempotency-key': key },
      data: { pedidoId: 'pedido-hu04', componenteId: pedido.items[0].componenteId, cantidad, fechaRequerida: '2027-01-15', ...extra },
    });
    await expectStatus(await create(0, 'invalid'), 422);
    await expectStatus(await create(1, 'invalid-component', { componenteId: 'incompatible' }), 409);
    await expectStatus(await create(1, 'forbidden', {}, scoped.cookie), 403);
    const first = await expectStatus(await create(30, 'first'), 201);
    const { data: order } = await first.json();
    assert.equal(order.saldo, 30);
    assert.equal(order.empresaId, pedido.empresaId);
    const list = await expectStatus(await request('/pedidos-aceptados?q=REF-HU04'), 200);
    assert.equal((await list.json()).data[0].items[0].saldoParaOrden, 20);
    const concurrent = await Promise.all([create(15, 'a'), create(15, 'b')]);
    assert.deepEqual(concurrent.map((response) => response.status).sort(), [201, 409]);
    await expectStatus(await create(15, 'first'), 409);
    const patch = (versionEsperada) => request(`/ordenes/${order.id}`, {
      method: 'PATCH', data: { versionEsperada, cantidad: 35 },
    });
    assert.equal((await (await expectStatus(await patch(1), 200)).json()).data.version, 2);
    await expectStatus(await patch(1), 409);
    await expectStatus(await request('/ordenes/ord-1052', { cookie: scoped.cookie }), 404);
    await activeServer.stop();
    activeServer = await startServer(dataDir, secret);
    const replay = await expectStatus(await create(30, 'first'), 201);
    assert.equal((await replay.json()).data.id, order.id);
    assert.equal((await (await request(`/ordenes/${order.id}`)).json()).data.cantidad, 35);
  });

  const api = (path, options = {}) => activeServer.request('/api/v1' + path, { cookie: admin.cookie, ...options });
  const post = (path, data, key, cookie = admin.cookie) => api(path, {
    method: 'POST', data, cookie, headers: { 'idempotency-key': key },
  });

  const demoActor = (profile) => login(activeServer, `demo.${profile}@hanex.example`);
  const namedActor = (name) => login(activeServer, `demo.${name}@hanex.example`, namedPassword);
  await t.test('Matriz funcional DEMO: módulos, URLs y endpoints desde sesión real', async () => {
    const cases = [
      ['direccion', '/inicio', '/calidad', '/operacion/resumen', '/ordenes/ord-1054/programacion', 403],
      ['planeamiento_pcp', '/produccion', '/calidad', '/ordenes/ord-1054/programacion', '/calidad/inspecciones', 403],
      ['preparacion_tecnica', '/catalogo', '/produccion', '/catalogo/componentes', '/ordenes', 403],
      ['calidad', '/calidad', '/produccion', '/calidad/inspecciones', '/calidad/inspecciones?ordenId=ord-1052', 404],
      ['materiales_logistica', '/materiales', '/produccion', '/ordenes/ord-1054/consumos', '/ordenes/ord-1052/consumos', 404],
      ['comercial', '/comercial', '/inicio', '/comercial/solicitudes', '/ordenes', 403],
      ['administracion', '/modulos', '/administracion', '/sesion', '/ordenes', 403],
    ];
    for (const [profile, allowed, denied, allowedApi, deniedApi, status] of cases) {
      const actor = await demoActor(profile);
      const modules = await activeServer.request('/modulos', actor);
      assert.equal(modules.status, 200, profile);
      const html = await modules.text();
      assert.ok(html.includes(`href="${allowed}"`), profile);
      assert.ok(!html.includes(`href="${denied}"`), profile);
      assert.equal((await activeServer.request(allowed, actor)).status, 200, profile);
      assert.equal((await activeServer.request(denied, actor)).status, 403, profile);
      await expectStatus(await api(allowedApi, actor), 200);
      await expectStatus(await api(deniedApi, actor), status);
    }
  });

  await t.test('Migración DEMO idempotente con respaldo y conservación de datos', async () => {
    const snapshot = await readState();
    const copy = join(dataDir, 'rbac-migration.json');
    const original = JSON.stringify(snapshot);
    await writeFile(copy, original);
    const run = (file, ...args) => execFileSync(process.execPath, ['scripts/migrate-demo-rbac.mjs', file, ...args], {
      encoding: 'utf8', env: { ...process.env, SYCLOX_DEMO_PASSWORD: namedPassword },
    });
    assert.match(run(copy), /añadir: 7/);
    assert.equal(await readFile(copy, 'utf8'), original);
    const first = run(copy, '--apply');
    const backup = first.match(/Respaldo previo: (.+)/)?.[1].trim();
    assert.ok(backup);
    assert.equal(await readFile(backup, 'utf8'), original);
    const migrated = JSON.parse(await readFile(copy, 'utf8'));
    const added = migrated.usuarios.slice(snapshot.usuarios.length);
    assert.equal(added.length, 7);
    assert.equal(new Set(added.map((user) => user.passwordHash)).size, 7);
    assert.deepEqual({ ...migrated, usuarios: migrated.usuarios.slice(0, snapshot.usuarios.length) }, snapshot);
    const migratedBytes = await readFile(copy, 'utf8');
    assert.match(run(copy, '--apply'), /añadir: 0/);
    assert.equal(await readFile(copy, 'utf8'), migratedBytes);
    const legacy = JSON.parse(migratedBytes);
    const legacyOwner = legacy.usuarios.find((user) => user.id === 'usr-demo-hanex-javier');
    Object.assign(legacyOwner, { perfil: 'direccion', alcanceGlobal: false, empresasPermitidas: ['emp-demo-a'] });
    await writeFile(copy, JSON.stringify(legacy));
    assert.match(run(copy, '--apply'), /actualizar: 1/);
    const upgraded = JSON.parse(await readFile(copy, 'utf8'));
    const upgradedOwner = upgraded.usuarios.find((user) => user.id === legacyOwner.id);
    assert.equal(upgradedOwner.passwordHash, legacyOwner.passwordHash);
    assert.equal(upgradedOwner.perfil, 'propietario');
    assert.equal(upgradedOwner.alcanceGlobal, true);
    assert.deepEqual(upgraded.sesiones, legacy.sesiones);
    assert.match(run(copy), /actualizar: 0/);
    const conflict = join(dataDir, 'rbac-conflict.json');
    await writeFile(conflict, JSON.stringify({ ...snapshot, usuarios: [
      ...snapshot.usuarios, { ...added[0], id: 'otro-id' },
    ] }));
    assert.throws(() => run(conflict), /Conflicto de identidad/);
    run(stateFile, '--apply');
  });

  await t.test('Las identidades nominativas usan roles existentes y el acceso de producción omite las opciones DEMO', async () => {
    const scenarios = [
      ['karen', 'Karen Morales Urbano', 'planeamiento_pcp', '/materiales', '/administracion', '/api/v1/operacion/resumen'],
      ['elsi', 'Elsi Camarena', 'materiales_logistica', '/materiales', '/produccion', '/api/v1/ordenes'],
      ['aldair', 'Aldair', 'preparacion_tecnica', '/produccion/planta', '/produccion', '/api/v1/ordenes'],
      ['cesia', 'Cesia', 'comercial', '/comercial', '/produccion', '/api/v1/ordenes'],
      ['jhuliana', 'Jhuliana Morales Urbano', 'administracion', '/modulos', '/administracion', '/api/v1/ordenes'],
      ['renzo', 'Renzo Paredes Quispe', 'calidad', '/calidad', '/administracion', '/api/v1/operacion/resumen'],
    ];
    const loginPage = await (await activeServer.request('/acceso')).text();
    for (const [slug, name, profile, allowed, denied, deniedApi] of scenarios) {
      assert.ok(!loginPage.includes(name));
      assert.ok(!loginPage.includes(`demo.${slug}@hanex.example`));
      const actor = await namedActor(slug);
      const technicalActor = await demoActor(profile);
      assert.equal(actor.body.session.usuario.nombre, name);
      assert.notEqual(actor.body.session.usuario.id, technicalActor.body.session.usuario.id);
      assert.ok(technicalActor.body.session.permisos.every((permission) => actor.body.session.permisos.includes(permission)));
      const allowedPage = await activeServer.request(allowed, actor);
      assert.equal(allowedPage.status, 200, slug);
      assert.match(await allowedPage.text(), new RegExp(name));
      assert.equal((await activeServer.request(denied, actor)).status, 403, slug);
      await expectStatus(await activeServer.request(deniedApi, actor), 403);
    }
    assert.ok(!loginPage.includes('Cuentas técnicas de prueba'));
    assert.ok(!loginPage.includes(password));
  });

  await t.test('Propietario supervisa todas las áreas y delega roles con controles y auditoría', async () => {
    const owner = await namedActor('javier');
    const forbidden = await namedActor('jhuliana');
    assert.equal(owner.body.session.usuario.nombre, 'Javier Ortega Soto');
    const modules = await (await activeServer.request('/modulos', owner)).text();
    for (const route of ['/inicio', '/produccion', '/produccion/planta', '/catalogo', '/calidad', '/materiales',
      '/comercial', '/posventa', '/produccion/recepciones', '/administracion', '/produccion/recorrido']) {
      assert.ok(modules.includes(`href="${route}"`), route);
      assert.equal((await activeServer.request(route, owner)).status, 200, route);
    }
    const dashboard = await (await activeServer.request('/inicio', owner)).text();
    assert.ok(dashboard.includes('Dashboard ejecutivo'));
    const visible = await (await api('/ordenes', owner)).json();
    assert.ok(visible.data.some((order) => order.empresaId === 'emp-demo-b'));
    await expectStatus(await api('/operaciones/op-1052-1/eventos', owner), 200);
    await expectStatus(await post('/calidad/inspecciones', {}, 'owner-quality-denial', owner.cookie), 403);
    await expectStatus(await post('/avances/example/ajustes', {}, 'owner-history-denial', owner.cookie), 403);
    const route = '/identidad/usuarios';
    await expectStatus(await api(route, forbidden), 403);
    const { data } = await (await api(route, owner)).json();
    assert.ok(!JSON.stringify(data).includes('passwordHash'));
    const target = data.users.find((user) => user.id === 'usr-demo-hanex-jhuliana');
    const apply = (changes) => api(route, {
      method: 'PATCH', cookie: owner.cookie, data: {
        usuarioId: target.id, roles: ['materiales_consulta'], motivo: 'Verificación de prueba', version: target.version, ...changes,
      },
    });
    await expectStatus(await apply({ usuarioId: owner.body.session.usuario.id }), 404);
    await expectStatus(await apply({ roles: ['propietario'] }), 422);
    await expectStatus(await apply({ motivo: '' }), 422);
    await expectStatus(await apply({}), 200);
    await expectStatus(await apply({}), 409);
    assert.equal((await activeServer.request('/materiales', forbidden)).status, 200);
    const { data: updated } = await (await api(route, owner)).json();
    assert.equal(updated.changes[0].actorId, owner.body.session.usuario.id);
    assert.deepEqual(updated.changes[0].siguiente, ['materiales_consulta']);
    await expectStatus(await apply({ roles: [], version: target.version + 1 }), 200);
  });

  await t.test('Finanzas DEMO, acciones de Calidad y respuestas de acceso diferenciadas', async () => {
    const [finance, owner, planner, quality, worker] = await Promise.all([
      namedActor('jhuliana'), namedActor('javier'), namedActor('karen'),
      demoActor('calidad'), namedActor('aldair'),
    ]);
    const modules = await (await activeServer.request('/modulos', finance)).text();
    const attendance = await expectStatus(await activeServer.request('/finanzas/asistencia', finance), 200);
    assert.match(await attendance.text(), /Validar en DEMO|Aprobar estimación DEMO/);
    const ownerAttendance = await expectStatus(await activeServer.request('/finanzas/asistencia', owner), 200);
    assert.doesNotMatch(await ownerAttendance.text(), /Aprobar estimación DEMO/);
    await expectStatus(await activeServer.request('/finanzas/asistencia', planner), 403);
    const { attendanceForPeriod, estimateAttendancePay } = await import('../src/modules/finanzas/attendance-demo.ts');
    const duplicate = attendanceForPeriod('2026-12', {}).find((row) => row.duplicate);
    assert.equal(duplicate.payable, 0);
    const corrected = attendanceForPeriod('2026-12', { [duplicate.id]: [{
      entry: '08:00', exit: '16:00', reason: 'Revisión sintética', at: '2026-12-02T20:00:00Z',
    }] }).find((row) => row.id === duplicate.id);
    assert.equal(corrected.payable, 480);
    assert.equal(estimateAttendancePay('18', corrected.payable), 14400);
    assert.ok(modules.includes('href="/finanzas"'));
    assert.ok(!modules.includes('href="/administracion"'));
    assert.equal((await activeServer.request('/administracion', finance)).status, 403);
    await expectStatus(await api('/identidad/usuarios', finance), 403);
    assert.equal((await activeServer.request('/finanzas', owner)).status, 200);
    assert.equal((await activeServer.request('/finanzas', planner)).status, 403);
    const deniedDetail = await activeServer.request('/finanzas/p-01', planner);
    assert.equal(deniedDetail.status, 403);
    assert.match(await deniedDetail.text(), /Acceso restringido/);
    const response = await activeServer.request('/finanzas?tipo=pago&estado=pendiente&q=prisma', finance);
    assert.equal(response.status, 200);
    const html = await response.text();
    const expected = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(832.25);
    const visible = html.split('</table>')[0];
    assert.equal(visible.split(expected).length - 1, 2, 'el total filtrado coincide con el importe de la tabla');
    assert.match(visible, /DEMO-P001/);
    assert.doesNotMatch(visible, /DEMO-C001|DEMO-P002/);
    assert.match(await (await activeServer.request('/finanzas/p-01', finance)).text(), /Insumos de taller/);
    const missing = await activeServer.request('/finanzas/no-existe', finance);
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /Vista no encontrada/);

    const anonymous = await activeServer.request('/finanzas');
    assert.equal(anonymous.status, 307);
    assert.equal(anonymous.headers.get('location'), '/acceso');
    await expectStatus(await activeServer.request('/api/v1/calidad/inspecciones'), 401);
    const qualityHome = (actor) => activeServer.request('/calidad', actor);
    assert.doesNotMatch(await (await qualityHome(owner)).text(), /href="\/calidad\/inspecciones\/nueva"/);
    assert.match(await (await qualityHome(quality)).text(), /href="\/calidad\/inspecciones\/nueva"/);
    assert.equal((await activeServer.request('/calidad/inspecciones/nueva', quality)).status, 200);
    assert.equal((await activeServer.request('/calidad/inspecciones/nueva', owner)).status, 403);
    await expectStatus(await post('/calidad/inspecciones', {}, 'quality-readonly', owner.cookie), 403);
    assert.match(await (await activeServer.request('/produccion/planta', worker)).text(), /Cuando Planeamiento programe/);
    assert.match(await (await activeServer.request('/catalogo', worker)).text(), /href="\/catalogo\/nuevo"/);
    assert.doesNotMatch(await (await activeServer.request('/catalogo', owner)).text(), /href="\/catalogo\/nuevo"/);
    assert.equal((await activeServer.request('/catalogo/nuevo', worker)).status, 200);
    assert.equal((await activeServer.request('/catalogo/nuevo', owner)).status, 403);
  });

  await t.test('HU05: ventanas adyacentes, solapes, secuencia y versión', async () => {
    const planner = await demoActor('planeamiento_pcp');
    const path = '/ordenes/ord-demo-a1/programacion';
    const { data: initial } = await (await api(path)).json();
    const first = {
      secuencia: 1, procesoId: 'proc-cnc', maquinaId: 'maq-cnc-01', operarioId: 'usr-operario-1',
      fecha: '2027-01-16', inicio: '2027-01-16T09:00:00Z', fin: '2027-01-16T10:00:00Z',
    };
    const second = { ...first, secuencia: 2, inicio: first.fin, fin: '2027-01-16T11:00:00Z' };
    const program = (operaciones, cookie) => api(path, {
      method: 'PUT', cookie: cookie ?? planner.cookie,
      data: { versionEsperada: initial.version, operaciones, prioridad: 'normal', fechaPrevista: first.fecha },
    });
    await expectStatus(await program([first], scoped.cookie), 403);
    await expectStatus(await program([first, { ...second, secuencia: 1 }]), 422);
    await expectStatus(await program([first, { ...second, inicio: first.inicio, maquinaId: 'maq-cnc-02' }]), 409);
    await expectStatus(await program([first, second]), 200);
    await expectStatus(await program([first]), 409);
    assert.equal((await (await api(path)).json()).data.operaciones.length, 2);
  });

  await t.test('Preparación técnica: separación de facultades, revisión fija y PDF asignado', async () => {
    const aldair = await namedActor('aldair');
    const karen = await namedActor('karen');
    const elsi = await namedActor('elsi');
    const worker = await login(activeServer, 'operario.cnc@hanex.example');
    const path = '/produccion/preparaciones';
    const command = (actor, data) => api(path, { method: 'POST', cookie: actor.cookie, data });
    const create = { accion: 'crear', orden: 'ord-demo-a1' };
    await expectStatus(await command(elsi, create), 403);
    const { data: revision } = await (await expectStatus(await command(aldair, create), 200)).json();
    const transition = (actor, accion, version, extra) =>
      command(actor, { accion, revisionId: revision.id, version, ...extra });
    await expectStatus(await transition(aldair, 'enviar', 1), 200);
    await expectStatus(await transition(aldair, 'aprobar', 2), 403);
    await expectStatus(await transition(karen, 'aprobar', 1), 409);
    await expectStatus(await transition(karen, 'aprobar', 2), 200);
    const schedule = await (await api('/ordenes/ord-demo-a1/programacion')).json();
    const operacionId = schedule.data.operaciones[0].id;
    await expectStatus(await transition(karen, 'vincular', 3, { operacionId }), 200);
    await expectStatus(await transition(karen, 'vincular', 4, { operacionId }), 409);
    const document = path + '?documento=' + revision.id + '&operacion=' + operacionId;
    await expectStatus(await api(document, { cookie: worker.cookie }), 200);
    assert.notEqual((await api(document, { cookie: elsi.cookie })).status, 200);
    const saved = (await readState()).preparacionesTecnicas.find((row) => row.id === revision.id);
    assert.equal(saved.estado, 'aprobada');
    assert.deepEqual(saved.historial.map((entry) => entry.accion), ['crear', 'enviar', 'aprobar', 'vincular']);
  });

  await t.test('HU06/HU19: reloj persistente, saldo, cierre explícito y doble conteo', async () => {
    const worker = await login(activeServer, 'operario.cnc@hanex.example');
    const path = '/operaciones/op-1054-2';
    const event = (tipo, versionEsperada, key, cookie) => post(path + '/eventos', { tipo, versionEsperada }, key, cookie ?? worker.cookie);
    await expectStatus(await event('pausa', 1, 'clock-invalid'), 409);
    await expectStatus(await event('inicio', 1, 'clock-supervisor', admin.cookie), 403);
    await expectStatus(await event('inicio', 1, 'clock-start'), 201);
    await expectStatus(await event('inicio', 1, 'clock-start'), 201);
    await expectStatus(await event('finalizacion', 2, 'clock-no-close'), 409);
    await expectStatus(await event('pausa', 2, 'clock-pause'), 201);
    const paused = await readState();
    const clock = paused.eventosOperacion.filter((row) => row.operacionId === 'op-1054-2');
    clock[0].ocurridoEn = '2026-12-02T09:00:00.000Z';
    clock[1].ocurridoEn = '2026-12-02T09:12:00.000Z';
    await writeFile(stateFile, JSON.stringify(paused));
    assert.equal((await (await api(path + '/eventos')).json()).meta.tiempoEfectivoMin, 12);
    const advance = (cantidad, key) => post(path + '/avances', {
      maquinaId: 'maq-cnc-02', fechaEjecucion: '2026-12-02', cantidad, duracionMin: 15,
    }, key, worker.cookie);
    await expectStatus(await advance(1, 'paused'), 409);
    await expectStatus(await event('reanudacion', 3, 'clock-resume'), 201);
    await expectStatus(await advance(9, 'avance-9'), 201);
    await expectStatus(await advance(9, 'avance-9'), 201);
    const racers = await Promise.all([advance(7, 'avance-a'), advance(7, 'avance-b')]);
    assert.deepEqual(racers.map((response) => response.status).sort(), [201, 409]);
    await expectStatus(await advance(3, 'avance-final'), 201);
    const open = await (await api(path + '/eventos')).json();
    assert.equal(open.meta.estado, 'en_curso');
    await expectStatus(await event('finalizacion', 4, 'clock-close'), 201);
    await expectStatus(await advance(1, 'closed'), 409);
    const dashboard = (await (await api('/operacion/resumen')).json()).data;
    assert.equal(dashboard.piezasPorOrden.find((order) => order.ordenId === 'ord-1054').procesadas, 50);
  });

  await t.test('Importación de consumos: permiso, validación, vista previa sin cambios y deduplicación', async () => {
    const logistics = await demoActor('materiales_logistica');
    const path = activeServer.base + '/api/v1/materiales/importaciones';
    const header = 'origen,orden,materialId,unidad,fecha,cantidad\n';
    const valid = header + 'HU16-IMPORT,OP-DEMO-A1,mat-bronce-660,kg,2026-12-01,0.125\n';
    const request = (content, cookie = logistics.cookie, huella, name = 'consumos-demo.csv') => {
      const body = new FormData();
      body.append('archivo', new Blob([content]), name);
      body.append('area', 'materiales');
      if (huella) body.append('huella', huella);
      return fetch(path, { method: 'POST', headers: { cookie, origin: activeServer.base }, body });
    };
    await expectStatus(await request(valid, scoped.cookie), 403);
    await expectStatus(await request('invalid', logistics.cookie, undefined, 'incorrecto.xlsx'), 422);
    const original = await readState();
    const workbook = await readFile(new URL('../public/plantillas/consumos-demo.xlsx', import.meta.url));
    const excel = await (await expectStatus(await request(workbook, logistics.cookie, undefined, 'consumos-demo.xlsx'), 200)).json();
    assert.equal(excel.data.validas, 1);
    const invalid = await (await request(valid.replace('0.125', '-1'))).json();
    assert.equal(invalid.data.rechazadas, 1);
    const preview = await (await expectStatus(await request(valid), 200)).json();
    assert.equal(preview.data.validas, 1);
    assert.deepEqual(await readState(), original);
    const report = await (await expectStatus(await request(valid, logistics.cookie, preview.data.huella), 201)).json();
    await expectStatus(await request(valid, logistics.cookie, preview.data.huella), 409);
    const saved = await readState();
    assert.equal(saved.importacionesMateriales.find((row) => row.id === report.data.id).registros.length, 1);
    assert.equal(saved.consumos.length, (original.consumos?.length ?? 0) + 1);
  });

  await t.test('HU08: decimales exactos, unidades separadas, ajustes y alcance', async () => {
    const logistics = await demoActor('materiales_logistica');
    const path = '/ordenes/ord-1054/consumos';
    const input = { materialId: 'mat-bronce-660', unidad: 'kg', cantidad: '0.1', fecha: '2026-12-02' };
    await expectStatus(await post(path, input, 'denied', scoped.cookie), 403);
    await expectStatus(await post(path, { ...input, unidad: 'lb' }, 'invalid-unit'), 422);
    await expectStatus(await api('/ordenes/ord-1054', { method: 'PATCH', cookie: logistics.cookie, data: { cantidad: 50, versionEsperada: 1 } }), 403);
    const first = await expectStatus(await post(path, input, 'consumo-1', logistics.cookie), 201);
    const { data: consumption } = await first.json();
    assert.equal((await (await post(path, input, 'consumo-1', logistics.cookie)).json()).data.id, consumption.id);
    await expectStatus(await post(path, { ...input, cantidad: '0.2' }, 'consumo-2'), 201);
    await expectStatus(await post(path, { ...input, unidad: 'm' }, 'consumo-3'), 201);
    const { meta } = await (await api(path + '?limite=1')).json();
    assert.equal(meta.totales.find((row) => row.unidad === 'kg').registrado, '0.300');
    assert.equal(meta.totales.find((row) => row.unidad === 'm').registrado, '0.100');
    const adjust = `/consumos/${consumption.id}/ajustes`;
    const correction = { versionEsperada: 1, cantidad: '0', motivo: 'Anulación de prueba' };
    const adjusted = await expectStatus(await post(adjust, correction, 'ajuste'), 201);
    const { data } = await adjusted.json();
    assert.equal(data.consumo.cantidad, '0.100');
    assert.equal(data.consumo.cantidadEfectiva, '0.000');
    await expectStatus(await post(adjust, correction, 'ajuste-obsoleto'), 409);
    await expectStatus(await api('/ordenes/ord-1052/consumos', { cookie: scoped.cookie }), 403);
  });

  await t.test('HU07/HU17/HU19: inspección, recepción parcial, carreras, archivos y trazabilidad', async () => {
    const quality = await demoActor('calidad');
    const planner = await demoActor('planeamiento_pcp');
    const logistics = await demoActor('materiales_logistica');
    const inspections = '/calidad/inspecciones';
    const base = { ordenId: 'ord-1054', fecha: '2026-12-03', observacion: 'Control sintético' };
    const inspected = await expectStatus(await post(inspections, {
      ...base, loteCodigo: 'L-40', cantidadInspeccionada: 40, resultado: 'conforme',
    }, 'insp-40', quality.cookie), 201);
    const { data: good } = await inspected.json();
    await expectStatus(await post(`${inspections}/${good.id}/liberaciones`, { versionEsperada: 1, cantidad: 1 }, 'planner-forbidden', planner.cookie), 403);
    const blocked = await expectStatus(await post(inspections, {
      ...base, loteCodigo: 'L-10', cantidadInspeccionada: 10, resultado: 'observada',
    }, 'insp-10'), 201);
    const { data: bad } = await blocked.json();
    await expectStatus(await post(inspections, {
      ...base, loteCodigo: 'L-OVER', cantidadInspeccionada: 1, resultado: 'conforme',
    }, 'insp-over'), 409);
    await expectStatus(await post(`${inspections}/${bad.id}/liberaciones`, { versionEsperada: 1, cantidad: 10 }, 'blocked'), 409);
    await expectStatus(await api(`${inspections}/${good.id}`, { cookie: scoped.cookie }), 403);

    const form = new FormData();
    form.set('versionEsperada', '1');
    form.set('archivo', new File(['%PDF-1.7\n'], 'certificado.pdf', { type: 'application/pdf' }));
    const certified = await expectStatus(await fetch(`${activeServer.base}/api/v1${inspections}/${good.id}/certificado`, {
      method: 'PUT', headers: { cookie: admin.cookie, origin: activeServer.base }, body: form,
    }), 200);
    const certificate = (await certified.json()).data.certificado;
    await expectStatus(await api(`/archivos/${certificate.id}`), 200);
    await expectStatus(await api(`/archivos/${certificate.id}`, { cookie: scoped.cookie }), 403);
    await expectStatus(await api(`${inspections}/${bad.id}/certificado`, {
      method: 'PUT', data: { versionEsperada: 1, archivoId: 'arq-sol-b1' },
    }), 404);

    const released = await expectStatus(await post(`${inspections}/${good.id}/liberaciones`, {
      versionEsperada: 2, cantidad: 40,
    }, 'release-40', quality.cookie), 201);
    const { data: release } = await released.json();
    const path = '/ordenes/ord-1054/recepciones';
    const { meta } = await (await api(path)).json();
    const receipt = (referencia, cantidad, key, versionEsperada = meta.versionOrden) => post(path, {
      liberacionId: release.liberacion.id, referencia, cantidad, versionEsperada,
    }, key, logistics.cookie);
    const competing = await Promise.all([receipt('R-A', 25, 'receive-a'), receipt('R-B', 25, 'receive-b')]);
    assert.deepEqual(competing.map((response) => response.status).sort(), [201, 409]);
    const success = competing[0].status === 201 ? 'a' : 'b';
    await expectStatus(await receipt(`R-${success}`, 25, `receive-${success}`), 201);
    await expectStatus(await receipt(`R-${success}`, 25, 'receive-duplicate'), 409);
    const after = (await (await api(path)).json()).meta;
    assert.equal(after.lotes[0].disponibles, 15);

    const regularized = await expectStatus(await post(`${inspections}/${bad.id}/regularizaciones`, {
      versionEsperada: 1, resultado: 'conforme', motivo: 'Reinspección de prueba',
    }, 'regularize'), 201);
    assert.equal((await regularized.json()).data.inspeccion.resultado, 'observada');
    const second = await expectStatus(await post(`${inspections}/${bad.id}/liberaciones`, {
      versionEsperada: 2, cantidad: 10,
    }, 'release-10'), 201);
    const release10 = (await second.json()).data.liberacion.id;
    const current = (await (await api(path)).json()).meta;
    const race = await Promise.all([
      post(path, { liberacionId: release10, referencia: 'R-C', cantidad: 5, versionEsperada: current.versionOrden }, 'receipt-race'),
      post(`${inspections}/${bad.id}/regularizaciones`, { versionEsperada: 3, resultado: 'no_conforme', motivo: 'Bloqueo de prueba' }, 'block-race'),
    ]);
    assert.deepEqual(race.map((response) => response.status).sort(), [201, 409]);
    const trace = (await (await api('/trazabilidad?ordenId=ord-1054')).json()).data;
    for (const type of ['orden', 'operacion', 'avance', 'consumo', 'inspeccion_calidad', 'liberacion', 'recepcion_interna']) {
      assert.ok(trace.some((row) => row.tipo === type), type);
    }
    const balance = (await (await api('/operacion/resumen')).json()).data.piezasPorOrden.find((row) => row.ordenId === 'ord-1054');
    assert.equal(balance.procesadas, 50);
    assert.equal(balance.liberadas, 50);
    assert.equal(balance.recibidas, race[0].status === 201 ? 30 : 25);
    assert.equal(balance.entregadas, 0);
  });

  await t.test('Producción: eventos, consumos, bloqueos y recepciones sobreviven al reinicio', async () => {
    await activeServer.stop();
    activeServer = await startServer(dataDir, secret);
    const clock = (await (await api('/operaciones/op-1054-2/eventos')).json()).meta;
    assert.equal(clock.estado, 'finalizada');
    const consumptions = (await (await api('/ordenes/ord-1054/consumos')).json()).data;
    assert.ok(consumptions.some((row) => row.cantidad === '0.100' && row.cantidadEfectiva === '0.000'));
    const received = (await (await api('/ordenes/ord-1054/recepciones')).json()).data;
    assert.ok(received.some((row) => row.cantidad === 25));
    const orders = await readState();
    const closed = orders.ordenes.find((row) => row.id === 'ord-1052');
    closed.estado = 'entregada';
    await writeFile(stateFile, JSON.stringify(orders));
    await expectStatus(await post('/ordenes/ord-1052/consumos', {
      materialId: 'mat-bronce-660', unidad: 'kg', cantidad: '1.000', fecha: '2026-12-03',
    }, 'consumo-cerrado'), 409);
  });

  await t.test('Una orden nueva cruza PCP, Planta, Logística, Calidad y Dirección con el mismo ID', async () => {
    const [planner, worker, logistics, quality, direction, commercial] = await Promise.all([
      namedActor('karen'), namedActor('aldair'),
      namedActor('elsi'), demoActor('calidad'), namedActor('javier'),
      namedActor('cesia'),
    ]);
    const requestInput = { empresaId: 'emp-demo-a', descripcion: 'Requerimiento DEMO', cantidad: 5, referencia: 'RF-ORG' };
    await expectStatus(await post('/comercial/solicitudes', { ...requestInput, empresaId: 'emp-demo-b' }, 'flow-request-alien', commercial.cookie), 404);
    const request = await expectStatus(await post('/comercial/solicitudes', requestInput, 'flow-request', commercial.cookie), 201);
    const createdRequest = (await request.json()).data;
    const quote = await expectStatus(await post('/cotizaciones', {
      origen: { tipo: 'solicitud', solicitudId: createdRequest.id, componenteId: 'cmp-2048' },
      datos: { cantidad: 5, moneda: 'USD', margenPct: '20', costos: [
        { clase: 'material', concepto: 'Bronce', unidad: 'ud', cantidadPorUnidad: '1', costoUnitario: '10.00' },
      ], supuestos: [] },
    }, 'flow-quote', commercial.cookie), 201);
    const createdQuote = (await quote.json()).data;
    const snapshot = await readState();
    // La aceptación comercial se prepara en la semilla aislada hasta que exista su comando.
    snapshot.pedidosAceptados.push({
      ...snapshot.pedidosAceptados[0], id: 'pedido-rbac-flujo', referencia: createdRequest.codigo,
      versionCotizacionId: createdQuote.versionActualId,
      items: [{ id: 'item-rbac-flujo', componenteId: 'cmp-2048', cantidad: 5 }],
    });
    await writeFile(stateFile, JSON.stringify(snapshot));
    const response = await expectStatus(await post('/ordenes', {
      pedidoId: 'pedido-rbac-flujo', componenteId: 'cmp-2048', cantidad: 5, fechaRequerida: '2027-02-02',
    }, 'flow-order', planner.cookie), 201);
    const order = (await response.json()).data;
    const orderPath = `/ordenes/${order.id}`;
    const planned = await expectStatus(await api(orderPath + '/programacion', {
      method: 'PUT', cookie: planner.cookie, data: {
        prioridad: 'normal', fechaPrevista: '2027-02-01', versionEsperada: order.version,
        operaciones: [{ secuencia: 1, procesoId: 'proc-cnc', maquinaId: 'maq-cnc-02',
          operarioId: worker.body.session.usuario.id, fecha: '2027-02-01', turnoId: 'turno-manana' }],
      },
    }), 200);
    const operation = (await planned.json()).data.operaciones[0];
    const assignments = (await (await api('/planta/asignaciones?fecha=2027-02-01', worker)).json()).data;
    assert.deepEqual(assignments.map((row) => row.ordenId), [order.id]);
    await expectStatus(await api('/operaciones/op-1054-2/eventos', worker), 403);
    const opPath = `/operaciones/${operation.id}`;
    await expectStatus(await post(opPath + '/eventos', { tipo: 'inicio', versionEsperada: 1 }, 'flow-start', worker.cookie), 201);
    const advance = { cantidad: 5, maquinaId: 'maq-cnc-02', fechaEjecucion: '2027-02-01', duracionMin: 1 };
    await expectStatus(await post(opPath + '/avances', { ...advance, maquinaId: 'maq-cnc-01' }, 'flow-wrong-machine', worker.cookie), 422);
    await expectStatus(await post(opPath + '/avances', advance, 'flow-progress', worker.cookie), 201);
    const updatedOrder = await expectStatus(await api(orderPath, planner), 200);
    assert.equal((await updatedOrder.json()).data.saldo, 0);
    await expectStatus(await post(opPath + '/eventos', { tipo: 'finalizacion', versionEsperada: 2 }, 'flow-end', worker.cookie), 201);
    await expectStatus(await post(orderPath + '/consumos', {
      materialId: 'mat-bronce-660', unidad: 'kg', cantidad: '2.000', fecha: '2027-02-01',
    }, 'flow-material', logistics.cookie), 201);
    const inspected = await expectStatus(await post('/calidad/inspecciones', {
      ordenId: order.id, fecha: '2027-02-01', loteCodigo: 'RBAC', resultado: 'conforme', cantidadInspeccionada: 5, observacion: 'DEMO',
    }, 'flow-inspection', quality.cookie), 201);
    const inspection = (await inspected.json()).data;
    const released = await expectStatus(await post(`/calidad/inspecciones/${inspection.id}/liberaciones`, {
      cantidad: 5, versionEsperada: inspection.version,
    }, 'flow-release', quality.cookie), 201);
    const release = (await released.json()).data.liberacion;
    const { meta } = await (await api(orderPath + '/recepciones', logistics)).json();
    await expectStatus(await post(orderPath + '/recepciones', {
      liberacionId: release.id, cantidad: 3, referencia: 'RBAC-PARCIAL', versionEsperada: meta.versionOrden,
    }, 'flow-receipt', logistics.cookie), 201);
    const { data } = await (await api('/operacion/resumen', direction)).json();
    const balance = data.piezasPorOrden.find((row) => row.ordenId === order.id);
    assert.deepEqual(balance, {
      ordenId: order.id, objetivo: 5, procesadas: 5, conformes: 5, liberadas: 5, recibidas: 3, entregadas: 0,
    });
    await activeServer.stop();
    activeServer = await startServer(dataDir, secret);
    const persisted = await expectStatus(await activeServer.request(sessionPath, planner), 200);
    assert.equal((await persisted.json()).data.usuario.nombre, 'Karen Morales Urbano');
    const restarted = await namedActor('javier');
    const dashboard = await expectStatus(await api('/operacion/resumen', restarted), 200);
    assert.deepEqual((await dashboard.json()).data.piezasPorOrden.find((row) => row.ordenId === order.id), balance);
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

test('El acceso de desarrollo muestra las cuentas nominativas separadas y nunca muestra las contraseñas', async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'syclox-demo-access-'));
  const candidate = randomBytes(24).toString('base64url');
  const server = await startServer(dataDir, randomBytes(32).toString('base64url'), candidate);
  try {
    const response = await server.request('/acceso');
    assert.equal(response.status, 200);
    const html = await response.text();
    for (const label of ['Karen Morales Urbano — Planeamiento / PCP', 'Elsi Camarena — Asistencia administrativa',
      'Aldair — Preparación técnica y mecanizado', 'Javier Ortega Soto — Propietario / Dirección General', 'Cesia — Comercial',
      'Jhuliana Morales Urbano — Contabilidad y administración financiera', 'Renzo Paredes Quispe — Control de calidad y metrología',
      'Clientes DEMO', 'Cliente Minera Sierra Sur', 'Cliente Cordillera']) {
      assert.ok(html.includes(label), label);
    }
    assert.ok(!html.includes('Cuentas técnicas de prueba'));
    assert.ok(!html.includes(candidate));
    assert.ok(!html.includes(password));
    assert.equal((await login(server, 'demo.karen@hanex.example', candidate)).body.session.usuario.nombre, 'Karen Morales Urbano');
  } finally {
    await server.stop();
  }
});
