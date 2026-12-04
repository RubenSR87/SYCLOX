import { NextResponse } from 'next/server';
import { DomainError } from './problem';

export interface PaginationParams {
  pagina: number;
  limite: number;
}

export interface PaginationMeta {
  pagina: number;
  limite: number;
  total: number;
  [extra: string]: unknown;
}

export function privateHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);
  headers.set('Cache-Control', 'private, no-store');
  return headers;
}

export function jsonData<T>(data: T, init?: { status?: number; location?: string; headers?: HeadersInit }) {
  const headers = privateHeaders(init?.headers);
  if (init?.location) {
    headers.set('Location', init.location);
  }
  return NextResponse.json({ data }, { status: init?.status ?? 200, headers });
}

export function jsonPaginated<T>(
  data: T[],
  meta: PaginationMeta,
  init?: { status?: number; headers?: HeadersInit },
) {
  const headers = privateHeaders(init?.headers);
  return NextResponse.json({ data, meta }, { status: init?.status ?? 200, headers });
}

export function parsePagination(searchParams: URLSearchParams): PaginationParams {
  const rawPage = searchParams.get('pagina');
  const rawLimit = searchParams.get('limite');

  let pagina = 1;
  if (rawPage !== null && rawPage !== '') {
    if (!/^\d+$/.test(rawPage)) {
      throw new DomainError({
        status: 422,
        code: 'DATOS_INVALIDOS',
        detail: 'El parámetro pagina debe ser un entero positivo.',
        errors: [{ campo: 'pagina', mensaje: 'Debe ser mayor o igual a 1.' }],
      });
    }
    pagina = Number(rawPage);
    if (pagina < 1) {
      throw new DomainError({
        status: 422,
        code: 'DATOS_INVALIDOS',
        detail: 'El parámetro pagina debe ser mayor o igual a 1.',
        errors: [{ campo: 'pagina', mensaje: 'Debe ser mayor o igual a 1.' }],
      });
    }
  }

  let limite = 25;
  if (rawLimit !== null && rawLimit !== '') {
    if (!/^\d+$/.test(rawLimit)) {
      throw new DomainError({
        status: 422,
        code: 'DATOS_INVALIDOS',
        detail: 'El parámetro limite debe ser un entero entre 1 y 100.',
        errors: [{ campo: 'limite', mensaje: 'Debe estar entre 1 y 100.' }],
      });
    }
    limite = Number(rawLimit);
    if (limite < 1 || limite > 100) {
      throw new DomainError({
        status: 422,
        code: 'DATOS_INVALIDOS',
        detail: 'El parámetro limite debe estar entre 1 y 100.',
        errors: [{ campo: 'limite', mensaje: 'Debe estar entre 1 y 100.' }],
      });
    }
  }

  return { pagina, limite };
}

export function paginateSlice<T>(items: readonly T[], { pagina, limite }: PaginationParams) {
  const start = (pagina - 1) * limite;
  return {
    items: items.slice(start, start + limite),
    meta: {
      pagina,
      limite,
      total: items.length,
    },
  };
}

export async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    const parsed = (await request.json()) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Invalid JSON object');
    }
    return parsed as T;
  } catch {
    throw new DomainError({
      status: 400,
      code: 'PETICION_INVALIDA',
      detail: 'El cuerpo JSON de la petición es inválido o ilegible.',
    });
  }
}

export function verifySameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  if (origin === null && (fetchSite === null || fetchSite === 'same-origin')) return;

  const url = new URL(request.url);
  const host = request.headers.get('host') ?? url.host;
  const configuredOrigin = process.env.SYCLOX_PUBLIC_ORIGIN?.trim();
  const expectedOrigin = configuredOrigin || new URL(`${url.protocol}//${host}`).origin;

  if (origin !== expectedOrigin || fetchSite === 'cross-site') {
    throw new DomainError({
      status: 403,
      code: 'ACCESO_DENEGADO',
      detail: 'El origen de la petición no coincide con el servidor.',
    });
  }
}
