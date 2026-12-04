import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { readState, withTransaction } from '../db/storage';
import { hashPassword, verifyPassword } from '../db/seed';
import type { SycloxDatabase, UsuarioRecord } from '../db/types';
import { DomainError } from '../http/problem';
import {
  getInjectedSessionResolver,
  toPublicSession,
  type Actor,
  type SessionResolution,
  type SesionPublica,
} from './actor';
import { resolveEffectivePermissions } from './permissions';
import { effectiveCompanyIds } from '../db/rbac-demo';

export const SESSION_COOKIE_NAME = 'syclox_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 horas
const DEVELOPMENT_SECRET = 'syclox-dev-local-session-secret-change-in-prod';
const dummyPasswordHash = hashPassword(randomBytes(32).toString('base64url'));

function getSessionSecret(): string {
  const secret = process.env.SYCLOX_SESSION_SECRET?.trim() ?? '';
  if (process.env.NODE_ENV === 'production' && (secret.length < 32 || secret === DEVELOPMENT_SECRET)) {
    throw new Error('Configura SYCLOX_SESSION_SECRET con un valor aleatorio de al menos 32 caracteres.');
  }
  return secret || DEVELOPMENT_SECRET;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function signSessionCookieValue(rawToken: string): string {
  const sig = createHmac('sha256', getSessionSecret()).update(rawToken).digest('base64url');
  return `${rawToken}.${sig}`;
}

export function verifySessionCookieValue(cookieValue: string): string | null {
  const parts = cookieValue.split('.');
  if (parts.length !== 2) return null;
  const [rawToken, providedSig] = parts;
  if (!rawToken || !providedSig) return null;

  const expectedSig = createHmac('sha256', getSessionSecret()).update(rawToken).digest('base64url');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(providedBuf, expectedBuf)) return null;
  return rawToken;
}

function buildActorFromUser(
  db: SycloxDatabase,
  usuario: UsuarioRecord,
  empresaActivaId: string | null,
): Actor | null {
  if (!usuario.habilitado) return null;

  if (usuario.ambito === 'cliente') {
    const membresia = db.membresias.find(
      (m) =>
        m.usuarioId === usuario.id &&
        m.activa &&
        (!empresaActivaId || m.empresaId === empresaActivaId),
    );
    if (!membresia) return null;

    const empresa = db.empresas.find((e) => e.id === membresia.empresaId && e.activa);
    if (!empresa) return null;

    return {
      usuarioId: usuario.id,
      nombre: usuario.nombre,
      ambito: 'cliente',
      empresaId: empresa.id,
      empresaNombre: empresa.nombre,
      empresasPermitidas: [empresa.id],
      permisos: resolveEffectivePermissions(usuario),
    };
  }

  return {
    usuarioId: usuario.id,
    nombre: usuario.nombre,
    ambito: 'interno',
    empresaId: null,
    empresaNombre: null,
    empresasPermitidas: effectiveCompanyIds(usuario, db.empresas.filter((empresa) => empresa.activa).map((empresa) => empresa.id)),
    permisos: resolveEffectivePermissions(usuario),
  };
}

export async function resolveSessionFromCookieValue(
  cookieValue: string | undefined,
): Promise<SessionResolution> {
  const injected = getInjectedSessionResolver();
  if (injected) {
    return injected();
  }

  if (!cookieValue) {
    return { ok: false, reason: 'ausente' };
  }

  const rawToken = verifySessionCookieValue(cookieValue);
  if (!rawToken) {
    return { ok: false, reason: 'ausente' };
  }

  const db = await readState();
  const tokenHash = hashToken(rawToken);
  const sesion = db.sesiones.find((s) => s.tokenHash === tokenHash);
  if (!sesion) {
    return { ok: false, reason: 'ausente' };
  }
  if (sesion.revocadaEn) {
    return { ok: false, reason: 'revocada' };
  }
  const expiresAt = Date.parse(sesion.expiraEn);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    return { ok: false, reason: 'vencida' };
  }

  const usuario = db.usuarios.find((u) => u.id === sesion.usuarioId);
  if (!usuario || !usuario.habilitado) {
    return { ok: false, reason: 'deshabilitada' };
  }

  const actor = buildActorFromUser(db, usuario, sesion.empresaActivaId);
  if (!actor) {
    return { ok: false, reason: 'deshabilitada' };
  }

  return { ok: true, actor, sesionId: sesion.id };
}

export async function resolveCurrentSession(): Promise<SessionResolution> {
  const injected = getInjectedSessionResolver();
  if (injected) {
    return injected();
  }

  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return resolveSessionFromCookieValue(cookieValue);
}

export async function signInWithEmail(options: {
  email: string;
  password: string;
}): Promise<{
  cookieValue: string;
  expiresAt: Date;
  session: SesionPublica;
}> {
  getSessionSecret();
  const normalizedEmail = options.email.trim().toLowerCase();
  const password = options.password;

  return withTransaction((db) => {
    const usuario = db.usuarios.find((u) => u.email.toLowerCase() === normalizedEmail);
    const passwordMatches = verifyPassword(password, usuario?.passwordHash ?? dummyPasswordHash);
    const actor = normalizedEmail && password && passwordMatches && usuario
      ? buildActorFromUser(db, usuario, null)
      : null;
    if (!actor) {
      throw new DomainError({
        status: 401,
        code: 'CREDENCIALES_INVALIDAS',
        title: 'Acceso no autorizado',
        detail: 'Correo electrónico o contraseña incorrectos, o cuenta no habilitada.',
      });
    }

    const rawToken = randomBytes(32).toString('base64url');
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + SESSION_TTL_MS);

    db.sesiones.push({
      id: `ses-${randomUUID()}`,
      tokenHash: hashToken(rawToken),
      usuarioId: actor.usuarioId,
      empresaActivaId: actor.empresaId,
      creadaEn: createdAt.toISOString(),
      expiraEn: expiresAt.toISOString(),
      revocadaEn: null,
    });

    return {
      cookieValue: signSessionCookieValue(rawToken),
      expiresAt,
      session: toPublicSession(actor),
    };
  });
}

export async function signOutByCookieValue(cookieValue: string | undefined): Promise<void> {
  if (!cookieValue) return;
  const rawToken = verifySessionCookieValue(cookieValue);
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);

  await withTransaction((db) => {
    const sesion = db.sesiones.find((s) => s.tokenHash === tokenHash && !s.revocadaEn);
    if (sesion) {
      sesion.revocadaEn = new Date().toISOString();
    }
  });
}

export async function registerPasswordRecoveryRequest(email: string): Promise<{ accepted: true }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'Ingresa un correo electrónico válido.',
      errors: [{ campo: 'email', mensaje: 'Correo inválido.' }],
    });
  }

  await withTransaction((db) => {
    const usuario = db.usuarios.find((u) => u.email.toLowerCase() === normalizedEmail);
    db.recuperaciones.push({
      id: `rec-${randomUUID()}`,
      email: normalizedEmail,
      usuarioId: usuario?.id ?? null,
      canal: 'registro_local',
      creadaEn: new Date().toISOString(),
    });
  });

  return { accepted: true };
}
