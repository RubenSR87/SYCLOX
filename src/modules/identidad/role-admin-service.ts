import { randomUUID } from 'node:crypto';
import type { Actor } from '@/server/auth/actor';
import { canAccessEmpresa, requirePermission } from '@/server/auth/guards';
import { readState, withTransaction } from '@/server/db/storage';
import type { PerfilCodigo, UsuarioRecord } from '@/server/db/types';
import { DomainError } from '@/server/http/problem';

export const delegableRoles = [
  'direccion', 'planeamiento_pcp', 'preparacion_tecnica', 'operario_planta', 'calidad',
  'materiales_logistica', 'materiales_consulta', 'comercial', 'comercial_consulta', 'administracion',
] as const satisfies readonly PerfilCodigo[];

function manageable(actor: Actor, user: UsuarioRecord) {
  const roles = [user.perfil, ...(user.perfilesAdicionales ?? [])];
  return user.id !== actor.usuarioId && user.ambito === 'interno' && !user.alcanceGlobal &&
    !roles.some((role) => role === 'propietario' || role === 'admin_interno') &&
    !(user.permisosExtra ?? []).some((permission) => permission.startsWith('identidad.')) &&
    Boolean(user.empresasPermitidas?.length && user.empresasPermitidas.every((id) => canAccessEmpresa(actor, id)));
}

function project(user: UsuarioRecord) {
  return {
    id: user.id, nombre: user.nombre, perfil: user.perfil,
    adicionales: user.perfilesAdicionales ?? [], version: user.versionRoles ?? 0,
    habilitado: user.habilitado,
  };
}

export async function listRoleAccounts(actor: Actor) {
  requirePermission(actor, 'identidad.usuarios.leer');
  const db = await readState();
  const users = db.usuarios.filter((user) => manageable(actor, user)).map(project);
  const ids = new Set(users.map((user) => user.id));
  const changes = (db.auditoriaRoles ?? []).filter((entry) => ids.has(entry.usuarioId)).slice(-25).reverse();
  return { users, changes };
}

export async function updateAdditionalRoles(actor: Actor, input: Record<string, unknown>) {
  requirePermission(actor, 'identidad.usuarios.leer');
  requirePermission(actor, 'identidad.roles.administrar');
  const { usuarioId, roles, version } = input;
  const motivo = typeof input.motivo === 'string' ? input.motivo.trim() : '';
  if (typeof usuarioId !== 'string' || !Array.isArray(roles) || roles.length > delegableRoles.length ||
      !roles.every((role) => delegableRoles.some((approved) => approved === role)) ||
      typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0 || !motivo || motivo.length > 500) {
    throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail: 'Indica roles delegables, versión y motivo.' });
  }
  return withTransaction((db) => {
    const user = db.usuarios.find((candidate) => candidate.id === usuarioId);
    if (!user || !manageable(actor, user)) {
      throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'Cuenta fuera del alcance de gestión.' });
    }
    if ((user.versionRoles ?? 0) !== version) {
      throw new DomainError({ status: 409, code: 'VERSION_DESACTUALIZADA', detail: 'Los roles cambiaron. Recarga la página.' });
    }
    const anterior = user.perfilesAdicionales ?? [];
    const protectedRoles = anterior.filter((role) => !delegableRoles.some((approved) => approved === role));
    const siguiente = [...new Set<PerfilCodigo>([...protectedRoles, ...roles])].filter((role) => role !== user.perfil).sort();
    if (anterior.length === siguiente.length && anterior.every((role) => siguiente.includes(role))) return project(user);
    user.perfilesAdicionales = siguiente;
    user.versionRoles = version + 1;
    (db.auditoriaRoles ??= []).push({
      id: randomUUID(), actorId: actor.usuarioId, usuarioId, anterior, siguiente,
      motivo, creadoEn: new Date().toISOString(), version: user.versionRoles,
    });
    return project(user);
  });
}
