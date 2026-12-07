import { NextResponse } from 'next/server';

export interface FieldError {
  campo: string;
  mensaje: string;
}

const STATUS_TITLES: Record<number, string> = {
  400: 'Petición inválida',
  401: 'Sesión requerida',
  403: 'Acceso denegado',
  404: 'Recurso no disponible',
  409: 'Conflicto',
  413: 'Archivo demasiado grande',
  415: 'Formato no admitido',
  422: 'Datos inválidos',
  500: 'Error interno del servidor',
};

export class DomainError extends Error {
  readonly status: number;
  readonly code: string;
  readonly title: string;
  readonly errors?: FieldError[];

  constructor(options: {
    status: number;
    code: string;
    detail: string;
    title?: string;
    errors?: FieldError[];
  }) {
    super(options.detail);
    this.name = 'DomainError';
    this.status = options.status;
    this.code = options.code;
    this.title = options.title ?? STATUS_TITLES[options.status] ?? 'Error';
    this.errors = options.errors;
  }
}

interface DomainErrorLike {
  name?: unknown;
  status: number;
  code: string;
  title?: unknown;
  message: string;
  errors?: FieldError[];
}

function isDomainError(error: unknown): error is DomainError | DomainErrorLike {
  if (error instanceof DomainError) return true;
  if (!error || typeof error !== 'object') return false;
  const candidate = error as Partial<DomainErrorLike>;
  return (
    candidate.name === 'DomainError' &&
    typeof candidate.status === 'number' &&
    Number.isFinite(candidate.status) &&
    typeof candidate.code === 'string' &&
    typeof candidate.message === 'string'
  );
}

export function problemBody(error: DomainError | DomainErrorLike) {
  const title =
    typeof error.title === 'string' && error.title
      ? error.title
      : STATUS_TITLES[error.status] ?? 'Error';
  return {
    type: 'about:blank',
    title,
    status: error.status,
    detail: error.message,
    code: error.code,
    ...(Array.isArray(error.errors) && error.errors.length > 0 ? { errors: error.errors } : {}),
  };
}

export function toProblemResponse(error: unknown, headers?: HeadersInit): NextResponse {
  let domainError: DomainError | DomainErrorLike;
  if (isDomainError(error)) {
    domainError = error;
  } else {
    console.error('[SYCLOX API 500]', error);
    domainError = new DomainError({
      status: 500,
      code: 'ERROR_INTERNO',
      detail: 'Ocurrió un error inesperado al procesar la solicitud.',
    });
  }

  const mergedHeaders = new Headers(headers);
  mergedHeaders.set('Content-Type', 'application/problem+json; charset=utf-8');
  mergedHeaders.set('Cache-Control', 'private, no-store');

  return new NextResponse(JSON.stringify(problemBody(domainError)), {
    status: domainError.status,
    headers: mergedHeaders,
  });
}
