import type { Ambito, PermisoCodigo } from '../db/types';

export interface Actor {
  usuarioId: string;
  nombre: string;
  ambito: Ambito;
  empresaId: string | null;
  empresaNombre: string | null;
  empresasPermitidas: string[] | null; // null = todas las empresas para personal interno
  permisos: PermisoCodigo[];
}

export interface SesionPublica {
  usuario: {
    id: string;
    nombre: string;
  };
  ambito: Ambito;
  empresa: {
    id: string;
    nombre: string;
  } | null;
  permisos: PermisoCodigo[];
}

export type SessionResolution =
  | { ok: true; actor: Actor; sesionId: string }
  | { ok: false; reason: 'ausente' | 'vencida' | 'revocada' | 'deshabilitada' };

export type SessionResolver = () => Promise<SessionResolution>;

declare global {
  var __sycloxTestSessionResolver: SessionResolver | undefined;
}

export function setSessionResolverForTests(resolver: SessionResolver | null): void {
  globalThis.__sycloxTestSessionResolver = resolver ?? undefined;
}

export function getInjectedSessionResolver(): SessionResolver | null {
  return globalThis.__sycloxTestSessionResolver ?? null;
}

export function toPublicSession(actor: Actor): SesionPublica {
  return {
    usuario: {
      id: actor.usuarioId,
      nombre: actor.nombre,
    },
    ambito: actor.ambito,
    empresa: actor.empresaId
      ? {
          id: actor.empresaId,
          nombre: actor.empresaNombre ?? actor.empresaId,
        }
      : null,
    permisos: [...actor.permisos],
  };
}
