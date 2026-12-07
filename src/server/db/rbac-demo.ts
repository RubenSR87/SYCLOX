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

type NamedDemoAccount = {
  id: string; email: string; name: string; function: string; role: PerfilCodigo;
  extraRoles?: PerfilCodigo[]; allCompanies?: boolean; previousRole?: PerfilCodigo;
};

export const namedDemoAccounts: readonly NamedDemoAccount[] = [
  { id: 'usr-demo-hanex-karen', email: 'demo.karen@hanex.example', name: 'Karen Morales Urbano', function: 'Planeamiento / PCP y consulta de materiales', role: 'planeamiento_pcp', extraRoles: ['materiales_consulta'] },
  { id: 'usr-demo-hanex-elsi', email: 'demo.elsi@hanex.example', name: 'Elsi Camarena', function: 'Asistencia administrativa, logística y recepción', role: 'materiales_logistica', extraRoles: ['comercial_consulta'] },
  { id: 'usr-demo-hanex-aldair', email: 'demo.aldair@hanex.example', name: 'Aldair', function: 'Preparación técnica y mecanizado', role: 'preparacion_tecnica', extraRoles: ['operario_planta'] },
  { id: 'usr-demo-hanex-javier', email: 'demo.javier@hanex.example', name: 'Javier Ortega Soto', function: 'Propietario / Dirección General', role: 'propietario', previousRole: 'direccion', allCompanies: true },
  { id: 'usr-demo-hanex-cesia', email: 'demo.cesia@hanex.example', name: 'Cesia', function: 'Comercial y consulta logística', role: 'comercial', extraRoles: ['materiales_consulta'] },
  { id: 'usr-demo-hanex-jhuliana', email: 'demo.jhuliana@hanex.example', name: 'Jhuliana Morales Urbano', function: 'Contabilidad y administración financiera', role: 'administracion' },
  { id: 'usr-demo-hanex-renzo', email: 'demo.renzo@hanex.example', name: 'Renzo Paredes Quispe', function: 'Control de calidad y metrología', role: 'calidad' },
];

export const MIN_DEMO_PASSWORD_LENGTH = 12;

export function planNamedDemoAccounts(users: readonly UsuarioRecord[], activeIds: readonly string[]) {
  const technical = users.some((user) => user.id === 'usr-interno-1' &&
    user.email === 'interno.admin@hanex.example' && user.perfil === 'admin_interno');
  if (!technical || !activeIds.includes(companyA)) {
    throw new Error('El archivo no contiene la semilla técnica y la empresa DEMO esperadas.');
  }
  const missing: NamedDemoAccount[] = [];
  const updates: { user: UsuarioRecord; account: NamedDemoAccount }[] = [];
  for (const entry of namedDemoAccounts) {
    const matching = users.filter((user) => user.id === entry.id || user.email.toLowerCase() === entry.email);
    if (matching.length === 0) {
      missing.push(entry);
    } else if (matching.length !== 1 || matching[0].id !== entry.id ||
        matching[0].email.toLowerCase() !== entry.email || matching[0].ambito !== 'interno') {
      throw new Error(`Conflicto de identidad DEMO para ${entry.email}. Revisa el archivo antes de aplicar.`);
    }
    if (matching.length === 1) {
      const user = matching[0];
      // A managed role assignment takes precedence over DEMO defaults.
      if (user.versionRoles || (user.perfil !== entry.role && user.perfil !== entry.previousRole)) continue;
      if (entry.allCompanies && !user.alcanceGlobal && (user.permisosExtra.length || user.perfilesAdicionales?.length)) {
        throw new Error(`Revisa las concesiones personalizadas de ${user.email} antes de ampliar su alcance DEMO.`);
      }
      if (user.perfil !== entry.role || (entry.extraRoles ?? []).some((role) => !user.perfilesAdicionales?.includes(role)) ||
          (entry.allCompanies && !user.alcanceGlobal)) updates.push({ user, account: entry });
    }
  }
  return { missing, updates };
}

export function buildNamedDemoAccounts(
  entries: readonly (typeof namedDemoAccounts)[number][],
  hashPassword: () => string,
  timestamp: string,
): UsuarioRecord[] {
  return entries.map(({ id, email, name, role, allCompanies, extraRoles }) => ({
    id, email, nombre: name, perfil: role, perfilesAdicionales: extraRoles, passwordHash: hashPassword(),
    ambito: 'interno', permisosExtra: [], permisosDenegados: [],
    empresasPermitidas: allCompanies ? null : [companyA], alcanceGlobal: Boolean(allCompanies), habilitado: true, creadoEn: timestamp,
  }));
}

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
