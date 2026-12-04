import { forbidden, redirect } from 'next/navigation';
import { canOpenInternalPage, workspaceEntry, type InternalPage } from '@/modules/identidad/workspace-access';
import type { Ambito, PermisoCodigo } from '../db/types';
import { DomainError } from '../http/problem';
import type { Actor } from './actor';
import { resolveCurrentSession } from './session-service';

export async function requireActor(): Promise<Actor> {
  const resolution = await resolveCurrentSession();
  if (!resolution.ok) {
    throw new DomainError({
      status: 401,
      code: 'SESION_REQUERIDA',
      detail:
        resolution.reason === 'vencida'
          ? 'La sesión ha expirado. Inicia sesión nuevamente.'
          : 'Se requiere una sesión activa y habilitada.',
    });
  }
  return resolution.actor;
}

export async function requireActorWithAmbito(ambito: Ambito): Promise<Actor> {
  const actor = await requireActor();
  if (actor.ambito !== ambito) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'El ámbito de la cuenta no permite acceder a esta operación.',
    });
  }
  return actor;
}

export function hasPermission(actor: Actor, permiso: PermisoCodigo): boolean {
  return actor.permisos.includes(permiso);
}

export function hasAnyPermission(actor: Actor, permisos: readonly PermisoCodigo[]): boolean {
  return permisos.some((permiso) => actor.permisos.includes(permiso));
}

export function requirePermission(actor: Actor, permiso: PermisoCodigo): void {
  if (!hasPermission(actor, permiso)) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: `No cuentas con el permiso requerido (${permiso}).`,
    });
  }
}

export function requireAnyPermission(actor: Actor, permisos: readonly PermisoCodigo[]): void {
  if (!hasAnyPermission(actor, permisos)) {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'No cuentas con permisos suficientes para esta operación.',
    });
  }
}

export function canAccessEmpresa(actor: Actor, empresaId: string | null): boolean {
  if (empresaId === null) {
    return actor.ambito === 'interno';
  }
  if (actor.ambito === 'cliente') {
    return actor.empresaId === empresaId;
  }
  if (actor.empresasPermitidas === null) {
    return true;
  }
  return actor.empresasPermitidas.includes(empresaId);
}

export function assertEmpresaScope(actor: Actor, empresaId: string | null): void {
  if (!canAccessEmpresa(actor, empresaId)) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El recurso solicitado no existe o no pertenece a tu ámbito.',
    });
  }
}

export function resolveEmpresaFilter(actor: Actor, requestedEmpresaId?: string | null): string[] | null {
  if (actor.ambito === 'cliente') {
    return actor.empresaId ? [actor.empresaId] : [];
  }
  const requested = requestedEmpresaId?.trim() || null;
  if (requested) {
    assertEmpresaScope(actor, requested);
    return [requested];
  }
  return actor.empresasPermitidas;
}

export async function requirePageActor(expectedAmbito: Ambito): Promise<Actor> {
  const resolution = await resolveCurrentSession();
  if (!resolution.ok) {
    const query = resolution.reason === 'vencida' ? '?estado=vencida' : '';
    redirect(`/acceso${query}`);
  }
  if (resolution.actor.ambito !== expectedAmbito) {
    redirect(workspaceEntry(resolution.actor.ambito));
  }
  return resolution.actor;
}

export async function requireInternalPageAccess(route: InternalPage): Promise<Actor> {
  const actor = await requirePageActor('interno');
  if (!canOpenInternalPage(route, actor.permisos)) forbidden();
  return actor;
}
