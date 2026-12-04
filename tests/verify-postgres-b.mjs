import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { mkdtempSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const pgBin = process.env.SYCLOX_PG_BIN;
assert.ok(pgBin, 'Configura SYCLOX_PG_BIN con el directorio bin de PostgreSQL.');
const executable = (name) => join(pgBin, process.platform === 'win32' ? name + '.exe' : name);
const run = (name, args, env = process.env) => execFileSync(executable(name), args, { env, encoding: 'utf8', timeout: 20_000 });
const base = mkdtempSync(join(tmpdir(), 'syclox-postgres-b-'));
const cluster = join(base, 'cluster');
const passwordFile = join(base, 'pilot-password');
const password = randomBytes(24).toString('base64url');
const port = String(randomInt(40000, 55000));
const env = { ...process.env, PGPASSWORD: password, PGCONNECT_TIMEOUT: '5' };
const user = 'syclox_pilot';
const connection = ['-h', '127.0.0.1', '-p', port, '-U', user];
const psql = [...connection, '-X', '-v', 'ON_ERROR_STOP=1', '-At', '-d', 'syclox_b_pilot'];
const sql = (statement) => run('psql', [...psql, '-c', statement], env).trim();
const control = (command, extra = []) => execFileSync(executable('pg_ctl'), [
  '-D', cluster, '-w', '-t', '10', ...extra, command,
], { stdio: 'inherit', timeout: 20_000 });
const escape = (name) => name.replaceAll("'", "''");

writeFileSync(passwordFile, password + '\n', { mode: 0o600, flag: 'wx' });
try {
  run('initdb', ['-D', cluster, '-U', user, '--auth=scram-sha-256', '--encoding=UTF8', '--locale=C', '--pwfile=' + passwordFile]);
} finally {
  unlinkSync(passwordFile);
}

let started = false;
try {
  control('start', ['-l', join(base, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${port}`]);
  started = true;
  run('createdb', [...connection, 'syclox_b_pilot'], env);
  run('psql', [...psql, '-f', 'arquitectura/b1-01-identidad.sql', '-f', 'arquitectura/b1-01-identidad-seed.sql',
    '-f', 'arquitectura/b-produccion-001.sql'], env);
  console.log('Migraciones y semilla de identidad ejecutadas en PostgreSQL', sql('SHOW server_version'));
  sql(`
    SET search_path TO b_produccion, public;
    INSERT INTO componente VALUES ('cmp');
    INSERT INTO maquina VALUES ('cnc');
    INSERT INTO pedido_aceptado VALUES ('ped','demo-a','REF',current_date);
    INSERT INTO pedido_item VALUES ('item','ped','cmp',50);
    INSERT INTO orden (id,pedido_id,item_id,empresa_id,componente_id,cantidad,fecha_requerida,prioridad,estado,creada_por,actualizada_por)
      VALUES ('orden-base','ped','item','demo-a','cmp',30,current_date,'normal','pendiente','demo-interno','demo-interno');
    INSERT INTO operacion (id,orden_id,secuencia,proceso_codigo,maquina_id,operario_id,ventana)
      VALUES ('op1','orden-base',1,'torno','cnc','demo-interno','[2027-01-01 12:00+00,2027-01-01 13:00+00)'),
             ('op2','orden-base',2,'fresa','cnc','demo-interno','[2027-01-01 13:00+00,2027-01-01 14:00+00)');
  `);
  assert.throws(() => sql(`INSERT INTO b_produccion.operacion (id,orden_id,secuencia,proceso_codigo,maquina_id,operario_id,ventana)
    VALUES ('overlap','orden-base',3,'torno','cnc','demo-interno','[2027-01-01 12:30+00,2027-01-01 13:30+00)')`), /exclusion/i);
  assert.throws(() => sql(`INSERT INTO b_produccion.orden
    (id,pedido_id,item_id,empresa_id,componente_id,cantidad,fecha_requerida,prioridad,estado,creada_por,actualizada_por)
    VALUES ('ajena','ped','item','demo-b','cmp',1,current_date,'normal','pendiente','demo-interno','demo-interno')`), /foreign key/i);

  const write = (id, delay) => promisify(execFile)(executable('psql'), [...psql, '-c', `
    BEGIN;
    SET LOCAL search_path TO b_produccion, public;
    SELECT pg_backend_pid();
    SELECT id FROM pedido_item WHERE id = 'item' FOR UPDATE;
    SELECT pg_sleep(${delay});
    INSERT INTO orden (id,pedido_id,item_id,empresa_id,componente_id,cantidad,fecha_requerida,prioridad,estado,creada_por,actualizada_por)
      SELECT '${escape(id)}','ped','item','demo-a','cmp',15,current_date,'normal','pendiente','demo-interno','demo-interno'
      WHERE (SELECT COALESCE(sum(cantidad), 0) FROM orden WHERE item_id = 'item') + 15 <= 50;
    COMMIT;
  `], { env, timeout: 12_000 });
  const writers = await Promise.all([write('orden-a', 0.4), write('orden-b', 0.4)]);
  const [firstPid, secondPid] = writers.map(({ stdout }) => stdout.match(/^\d+$/m)?.[0]);
  assert.ok(firstPid && secondPid);
  assert.notEqual(firstPid, secondPid);
  assert.equal(sql("SELECT sum(cantidad) FROM b_produccion.orden WHERE item_id='item'"), '45');
  console.log('Dos conexiones independientes respetaron el saldo del ítem.');

  const transaction = (command) => promisify(execFile)(executable('psql'), [...psql, '-c', `
    BEGIN;
    SET LOCAL search_path TO b_produccion, public;
    SELECT id FROM orden WHERE id = 'orden-base' FOR UPDATE;
    ${command}
    COMMIT;
  `], { env, timeout: 12_000 });
  sql(`
    SET search_path TO b_produccion, public;
    INSERT INTO avance (id,operacion_id,cantidad_original,cantidad_efectiva,actor_id,fecha)
      VALUES ('avance-base','op1',20,20,'demo-interno',now());
    INSERT INTO inspeccion (id,orden_id,operacion_id,componente_id,lote,cantidad,resultado_original,
      resultado_efectivo,observacion,fecha,actor_id)
      VALUES ('insp','orden-base','op2','cmp','L-10',10,'conforme','conforme','piloto',current_date,'demo-interno');
    INSERT INTO liberacion (id,inspeccion_id,orden_id,cantidad,actor_id)
      VALUES ('lib','insp','orden-base',10,'demo-interno');
  `);
  const appendAdvance = (id) => transaction(`
    SELECT id FROM operacion WHERE id = 'op1' FOR UPDATE;
    INSERT INTO avance (id,operacion_id,cantidad_original,cantidad_efectiva,actor_id,fecha)
      SELECT '${escape(id)}','op1',7,7,'demo-interno',now()
      WHERE (SELECT sum(cantidad_efectiva) FROM avance WHERE operacion_id='op1') + 7
        <= (SELECT cantidad FROM orden WHERE id='orden-base');
  `);
  await Promise.all([appendAdvance('av-a'), appendAdvance('av-b')]);
  assert.equal(sql("SELECT sum(cantidad_efectiva) FROM b_produccion.avance WHERE operacion_id='op1'"), '27');
  const progression = await Promise.all([
    transaction(`
      INSERT INTO evento_operacion (id,operacion_id,secuencia,tipo,actor_id)
        SELECT 'last','op1',2,'finalizacion','demo-interno'
        WHERE (SELECT sum(cantidad_efectiva) FROM avance WHERE operacion_id='op1') =
          (SELECT cantidad FROM orden WHERE id='orden-base');
    `),
    transaction(`
      INSERT INTO avance (id,operacion_id,cantidad_original,cantidad_efectiva,actor_id,fecha)
        SELECT 'av-final','op1',3,3,'demo-interno',now()
        WHERE NOT EXISTS (SELECT 1 FROM evento_operacion WHERE operacion_id='op1' AND tipo='finalizacion');
    `),
  ]);
  assert.equal(progression.length, 2);
  assert.equal(sql("SELECT sum(cantidad_efectiva) FROM b_produccion.avance WHERE operacion_id='op1'"), '30');

  const receive = (id, reference, quantity) => transaction(`
    SELECT id FROM inspeccion WHERE id='insp' FOR UPDATE;
    SELECT id FROM liberacion WHERE id='lib' FOR UPDATE;
    INSERT INTO recepcion (id,liberacion_id,inspeccion_id,orden_id,referencia,cantidad,actor_id)
      SELECT '${escape(id)}','lib','insp','orden-base','${escape(reference)}',${quantity},'demo-interno'
      WHERE (SELECT resultado_efectivo FROM inspeccion WHERE id='insp') = 'conforme'
        AND (SELECT COALESCE(sum(cantidad),0) FROM recepcion WHERE liberacion_id='lib') + ${quantity}
          <= (SELECT cantidad FROM liberacion WHERE id='lib');
  `);
  await Promise.all([
    receive('r-race', 'R1', 2),
    transaction(`
      SELECT id FROM inspeccion WHERE id='insp' FOR UPDATE;
      UPDATE inspeccion SET resultado_efectivo='observada' WHERE id='insp'
        AND NOT EXISTS (SELECT 1 FROM recepcion WHERE inspeccion_id='insp');
    `),
  ]);
  const quality = sql(`SELECT resultado_efectivo || ':' ||
    (SELECT count(*) FROM b_produccion.recepcion WHERE inspeccion_id='insp')
    FROM b_produccion.inspeccion WHERE id='insp'`);
  assert.ok(['observada:0', 'conforme:1'].includes(quality), quality);
  sql("UPDATE b_produccion.inspeccion SET resultado_efectivo='conforme' WHERE id='insp'");
  await Promise.all([receive('r-a', 'R2', 7), receive('r-b', 'R3', 7)]);
  assert.equal(sql("SELECT sum(cantidad) FROM b_produccion.recepcion WHERE liberacion_id='lib'"), quality === 'observada:0' ? '7' : '9');
  console.log('Avances, cierre y recepción concurrentes comprobados con transacciones SQL independientes.');

  sql("BEGIN; UPDATE b1_identidad.sesion SET revocada_en=now() WHERE id='demo-revocable'; ROLLBACK;");
  assert.equal(sql("SELECT revocada_en IS NULL FROM b1_identidad.sesion WHERE id='demo-revocable'"), 't');
  sql("UPDATE b1_identidad.sesion SET revocada_en=now() WHERE id='demo-revocable'");
  control('restart', ['-l', join(base, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${port}`]);
  assert.equal(sql("SELECT revocada_en IS NULL FROM b1_identidad.sesion WHERE id='demo-revocable'"), 'f');
  assert.equal(sql('SELECT count(*) FROM b_produccion.orden'), '2');
  console.log('Integridad referencial, exclusiones, rollback y persistencia tras reinicio comprobados.');
} finally {
  if (started) control('stop', ['-m', 'fast']);
}
