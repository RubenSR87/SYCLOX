import { constants } from 'node:fs';
import { copyFileSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomBytes, scryptSync } from 'node:crypto';
import { resolve } from 'node:path';
import { migrateDemoProfiles } from '../src/server/db/rbac-demo.ts';

const [file, option] = process.argv.slice(2);
if (!file || (option && option !== '--apply')) {
  throw new Error('Uso: node scripts/migrate-demo-rbac.mjs <syclox-db.json> [--apply]');
}
const dbPath = resolve(file);
const original = readFileSync(dbPath, 'utf8');
const db = JSON.parse(original);
const password = process.env.SYCLOX_DEMO_PASSWORD;
if (option === '--apply' && (!password || password.length < 12)) {
  throw new Error('Configura SYCLOX_DEMO_PASSWORD con una contraseña exclusiva de DEMO de al menos 12 caracteres.');
}
const salt = randomBytes(16).toString('hex');
const hash = `${salt}:${scryptSync(password || randomBytes(24).toString('hex'), salt, 32).toString('hex')}`;
const before = db.usuarios.length;
const changed = migrateDemoProfiles(db.usuarios, db.empresas.filter((row) => row.activa).map((row) => row.id), hash);
console.log(`Cambios RBAC: ${changed ? 'sí' : 'no'}. Perfiles DEMO por añadir: ${db.usuarios.length - before}.`);
if (option === '--apply' && changed) {
  const backup = `${dbPath}.rbac-${Date.now()}.bak`;
  if (readFileSync(dbPath, 'utf8') !== original) throw new Error('El archivo cambió. Detén la aplicación y vuelve a intentar.');
  copyFileSync(dbPath, backup, constants.COPYFILE_EXCL);
  const staged = `${backup}.tmp`;
  writeFileSync(staged, JSON.stringify(db, null, 2), { flag: 'wx', mode: 0o600 });
  if (readFileSync(dbPath, 'utf8') !== original) throw new Error('El archivo cambió. Se conserva el respaldo.');
  renameSync(staged, dbPath);
  console.log(`Respaldo previo: ${backup}`);
}
