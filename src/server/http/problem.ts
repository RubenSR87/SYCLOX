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

export function problemBody(error: DomainError) {
  return {
    type: 'about:blank',
    title: error.title,
    status: error.status,
    detail: error.message,
    code: error.code,
    ...(error.errors && error.errors.length > 0 ? { errors: error.errors } : {}),
  };
}

export function toProblemResponse(error: unknown, headers?: HeadersInit): NextResponse {
  const domainError =
    error instanceof DomainError
      ? error
      : new DomainError({
          status: 500,
          code: 'ERROR_INTERNO',
          detail: 'Ocurrió un error inesperado al procesar la solicitud.',
        });

  const mergedHeaders = new Headers(headers);
  mergedHeaders.set('Content-Type', 'application/problem+json; charset=utf-8');
  mergedHeaders.set('Cache-Control', 'private, no-store');

  return new NextResponse(JSON.stringify(problemBody(domainError)), {
    status: domainError.status,
    headers: mergedHeaders,
  });
}
