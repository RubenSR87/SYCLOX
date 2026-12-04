import type { SesionPublica } from '@/server/auth/actor';

export type SessionPortErrorCode = 'SESION_REQUERIDA' | 'ACCESO_DENEGADO' | 'CREDENCIALES_INVALIDAS';

export type SessionPortResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 401 | 403; code: SessionPortErrorCode; detail: string };

export interface SessionPort {
  getSession(): Promise<SessionPortResult<SesionPublica>>;
  signIn(email: string, password: string): Promise<SessionPortResult<SesionPublica>>;
  signOut(): Promise<{ ok: boolean }>;
}

export type SyntheticSessionScenario = 'interno_multirrol' | 'sesion_vencida' | 'cliente';

export function filterInternalNavigationByPermissions<
  T extends { href: string; requiredAny?: readonly string[] },
>(items: readonly T[], permisos: readonly string[]): T[] {
  const granted = new Set(permisos);
  return items.filter((item) => {
    if (!item.requiredAny || item.requiredAny.length === 0) return true;
    return item.requiredAny.some((code) => granted.has(code));
  });
}

export const INTERNAL_ROUTE_PERMISSIONS: Record<string, readonly string[]> = {
  '/modulos': [],
  '/inicio': ['produccion.resumen.leer'],
  '/catalogo': ['catalogo.leer'],
  '/comercial': ['cotizaciones.leer', 'cotizaciones.revisar', 'comercial.solicitudes.leer'],
  '/produccion': ['ordenes.leer', 'produccion.programacion.leer', 'produccion.recepciones.leer'],
  '/produccion/planta': ['produccion.asignaciones.leer', 'produccion.avances.leer'],
  '/produccion/recorrido': [],
  '/calidad': ['calidad.inspecciones.leer', 'trazabilidad.leer'],
  '/materiales': ['materiales.consumos.leer'],
  '/posventa': ['posventa.reportes.leer', 'posventa.evaluaciones.leer'],
  '/administracion': ['ordenes.leer', 'produccion.recepciones.leer'],
};

export function canAccessInternalHref(href: string, permisos: readonly string[]): boolean {
  const required = INTERNAL_ROUTE_PERMISSIONS[href];
  if (!required || required.length === 0) return true;
  const set = new Set(permisos);
  return required.some((p) => set.has(p));
}

export function createSyntheticSessionPort(scenario: SyntheticSessionScenario): SessionPort {
  const internalSession: SesionPublica = {
    usuario: { id: 'usr-sintetico-multi', nombre: 'Planeamiento y Planta' },
    ambito: 'interno',
    empresa: null,
    permisos: [
      'ordenes.leer',
      'ordenes.crear',
      'ordenes.editar',
      'produccion.programacion.leer',
      'produccion.programar',
      'produccion.asignaciones.leer',
      'produccion.avances.leer',
      'produccion.avances.crear',
      'produccion.resumen.leer',
      'produccion.recepciones.leer',
      'produccion.recepciones.crear',
      'calidad.inspecciones.leer',
      'materiales.consumos.leer',
    ],
  };

  const clientSession: SesionPublica = {
    usuario: { id: 'usr-cliente-a', nombre: 'Andrea Rojas' },
    ambito: 'cliente',
    empresa: { id: 'emp-demo-a', nombre: 'Minera Sierra Sur' },
    permisos: ['portal.solicitudes.leer', 'portal.cotizaciones.leer', 'portal.pedidos.leer'],
  };

  let signedOut = false;

  return {
    async getSession() {
      if (signedOut || scenario === 'sesion_vencida') {
        return {
          ok: false,
          status: 401,
          code: 'SESION_REQUERIDA',
          detail: 'La sesión ha expirado o fue cerrada.',
        };
      }
      if (scenario === 'cliente') {
        return { ok: true, data: clientSession };
      }
      return { ok: true, data: internalSession };
    },
    async signIn(email, password) {
      if (!email.trim() || password !== 'Hanex2026!' || scenario === 'sesion_vencida') {
        return {
          ok: false,
          status: 401,
          code: 'CREDENCIALES_INVALIDAS',
          detail: 'Correo electrónico o contraseña incorrectos, o cuenta no habilitada.',
        };
      }
      signedOut = false;
      return {
        ok: true,
        data: scenario === 'cliente' ? clientSession : internalSession,
      };
    },
    async signOut() {
      signedOut = true;
      return { ok: true };
    },
  };
}

export const httpSessionPort: SessionPort = {
  async getSession() {
    const res = await fetch('/api/v1/sesion', { cache: 'no-store' });
    const body = (await res.json().catch(() => null)) as {
      data?: SesionPublica;
      code?: SessionPortErrorCode;
      detail?: string;
    } | null;

    if (!res.ok || !body?.data) {
      return {
        ok: false,
        status: res.status === 403 ? 403 : 401,
        code: body?.code ?? 'SESION_REQUERIDA',
        detail: body?.detail ?? 'Se requiere una sesión activa.',
      };
    }
    return { ok: true, data: body.data };
  },
  async signIn(email, password) {
    const res = await fetch('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = (await res.json().catch(() => null)) as {
      session?: SesionPublica;
      detail?: string;
    } | null;

    if (!res.ok || !body?.session) {
      return {
        ok: false,
        status: 401,
        code: 'CREDENCIALES_INVALIDAS',
        detail: body?.detail ?? 'Correo electrónico o contraseña incorrectos, o cuenta no habilitada.',
      };
    }
    return { ok: true, data: body.session };
  },
  async signOut() {
    const res = await fetch('/api/auth/sign-out', { method: 'POST' });
    return { ok: res.ok };
  },
};
