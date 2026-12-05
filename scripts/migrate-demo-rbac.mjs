import { constants } from 'node:fs';
import { copyFileSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomBytes, scryptSync } from 'node:crypto';
import { resolve } from 'node:path';
import { buildNamedDemoAccounts, MIN_DEMO_PASSWORD_LENGTH, planNamedDemoAccounts } from '../src/server/db/rbac-demo.ts';

const [file, option] = process.argv.slice(2);
if (!file || process.argv.length > 4 || (option && option !== '--apply')) {
  throw new Error('Uso: node scripts/migrate-demo-rbac.mjs <syclox-db.json> [--apply]');
}
const dbPath = resolve(file);
const original = readFileSync(dbPath, 'utf8');
const db = JSON.parse(original);
const { missing, updates } = planNamedDemoAccounts(db.usuarios, db.empresas.filter((row) => row.activa).map((row) => row.id));
console.log(`Cuentas DEMO nominativas por añadir: ${missing.length}.`);
for (const { name, email, role } of missing) console.log(`- ${name} (${email}) · ${role}`);
console.log(`Cuentas DEMO nominativas por actualizar: ${updates.length}.`);
for (const { user, account } of updates) console.log(`- ${user.email} · ${[account.role, ...(account.extraRoles ?? [])].join(', ')}`);
if (option === '--apply' && (missing.length > 0 || updates.length > 0)) {
  const password = process.env.SYCLOX_DEMO_PASSWORD;
  if (missing.length > 0 && (!password || password.length < MIN_DEMO_PASSWORD_LENGTH)) {
    throw new Error(`Configura SYCLOX_DEMO_PASSWORD con una contraseña exclusiva de DEMO de al menos ${MIN_DEMO_PASSWORD_LENGTH} caracteres.`);
  }
  const additions = buildNamedDemoAccounts(missing, () => {
    const salt = randomBytes(16).toString('hex');
    return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
  }, new Date().toISOString());
  db.usuarios.push(...additions);
  for (const { user, account } of updates) {
    user.perfil = account.role;
    user.perfilesAdicionales = [...new Set([...(user.perfilesAdicionales ?? []), ...(account.extraRoles ?? [])])];
    if (account.allCompanies) {
      user.alcanceGlobal = true;
      user.empresasPermitidas = null;
    }
  }
  const backup = `${dbPath}.rbac-${Date.now()}.bak`;
  if (readFileSync(dbPath, 'utf8') !== original) throw new Error('El archivo cambió. Detén la aplicación y vuelve a intentar.');
  copyFileSync(dbPath, backup, constants.COPYFILE_EXCL);
  const staged = `${backup}.tmp`;
  writeFileSync(staged, JSON.stringify(db, null, 2), { flag: 'wx', mode: 0o600 });
  if (readFileSync(dbPath, 'utf8') !== original) throw new Error('El archivo cambió. Se conserva el respaldo.');
  renameSync(staged, dbPath);
  console.log(`Respaldo previo: ${backup}`);
}
