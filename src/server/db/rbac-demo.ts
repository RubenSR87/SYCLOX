import type { PerfilCodigo, UsuarioRecord } from './types';

const companyA = 'emp-demo-a';
const companyB = 'emp-demo-b';
const legacyDemoScopes = [
  { id: 'usr-interno-1', email: 'interno.admin@hanex.example', perfil: 'admin_interno', companies: null },
  { id: 'usr-operario-1', email: 'operario.cnc@hanex.example', perfil: 'operario_planta', companies: [companyA] },
  { id: 'usr-operario-2', email: 'operario.otro@hanex.example', perfil: 'operario_planta', companies: [companyA, companyB] },
  { id: 'usr-revisor-1', email: 'revisor.comercial@hanex.example', perfil: 'revisor_comercial', companies: [companyA, companyB] },
] as const;

export const demoProfiles = [
  ['direccion', 'Dirección'],
  ['planeamiento_pcp', 'Planeamiento PCP'],
  ['preparacion_tecnica', 'Preparación técnica'],
  ['calidad', 'Calidad'],
  ['materiales_logistica', 'Materiales y logística'],
  ['comercial', 'Comercial'],
  ['administracion', 'Administración'],
] as const satisfies readonly (readonly [PerfilCodigo, string])[];

export function effectiveCompanyIds(user: UsuarioRecord, activeIds: readonly string[]): string[] {
  if (user.empresasPermitidas !== null) return user.empresasPermitidas.filter((id) => activeIds.includes(id));
  if (user.alcanceGlobal === true) return [...activeIds];
  const legacy = user.alcanceGlobal === undefined && legacyDemoScopes.find(
    (entry) => entry.id === user.id && entry.email === user.email && entry.perfil === user.perfil,
  );
  return legacy ? (legacy.companies ?? activeIds).filter((id) => activeIds.includes(id)) : [];
}

export function buildDemoProfiles(passwordHash: string, timestamp: string): UsuarioRecord[] {
  return demoProfiles.map(([perfil, label]) => ({
    id: `usr-demo-rbac-${perfil}`,
    email: `demo.${perfil}@hanex.example`,
    nombre: `DEMO · ${label}`,
    passwordHash, ambito: 'interno', perfil, permisosExtra: [], permisosDenegados: [],
    empresasPermitidas: [companyA], alcanceGlobal: false, habilitado: true, creadoEn: timestamp,
  }));
}

export function migrateDemoProfiles(users: UsuarioRecord[], activeIds: readonly string[], passwordHash: string): boolean {
  const technical = users.find((user) => user.id === 'usr-interno-1' &&
    user.email === 'interno.admin@hanex.example' && user.perfil === 'admin_interno');
  if (!technical || !activeIds.includes(companyA)) return false;
  let changed = false;
  for (const entry of legacyDemoScopes) {
    const user = users.find((item) => item.id === entry.id && item.email === entry.email && item.perfil === entry.perfil);
    if (!user || user.alcanceGlobal !== undefined || user.empresasPermitidas !== null) continue;
    user.alcanceGlobal = entry.companies === null;
    if (entry.companies) user.empresasPermitidas = entry.companies.filter((id) => activeIds.includes(id));
    changed = true;
  }
  for (const user of buildDemoProfiles(passwordHash, technical.creadoEn)) {
    if (users.some((item) => item.id === user.id || item.email.toLowerCase() === user.email)) continue;
    users.push(user);
    changed = true;
  }
  return changed;
}
