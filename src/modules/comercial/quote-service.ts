import { randomUUID } from 'node:crypto';
import type { Actor } from '@/server/auth/actor';
import {
  assertEmpresaScope,
  canAccessEmpresa,
  hasAnyPermission,
  requireAnyPermission,
  requirePermission,
} from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type {
  CotizacionRecord,
  EstadoVersionCotizacion,
  OrigenCotizacion,
  SycloxDatabase,
  VersionCotizacionRecord,
} from '@/server/db/types';
import { runIdempotentTransaction, hashPayload } from '@/server/http/idempotency';
import { DomainError, type FieldError } from '@/server/http/problem';
import { paginateSlice, type PaginationMeta, type PaginationParams } from '@/server/http/response';
import { calcularCotizacion } from './quote-calculator';

export interface CotizacionResumen {
  id: string;
  codigo: string;
  empresaId: string;
  empresaNombre: string;
  origen: OrigenCotizacion;
  referenciaEmite: string | null;
  estado: EstadoVersionCotizacion;
  versionActualId: string;
  versionActualNumero: number;
  versionPublicadaId: string | null;
  actualizadaEn: string;
}

export interface CotizacionDetalle extends CotizacionResumen {
  versiones: {
    id: string;
    numero: number;
    estado: EstadoVersionCotizacion;
    fechaPropuesta: string | null;
    creadaEn: string;
    importeTotal: string | null;
    moneda: string;
  }[];
  versionPublicada: {
    id: string;
    versionId: string;
    numero: number;
    importeTotal: string;
    moneda: string;
    fechaAprobada: string;
  } | null;
}

function findCotizacionByIdOrCodigo(db: SycloxDatabase, key: string): CotizacionRecord | null {
  return (
    db.cotizaciones.find((c) => c.id === key) ??
    db.cotizaciones.find((c) => c.codigo.toUpperCase() === key.trim().toUpperCase()) ??
    null
  );
}

function assertValidOptionalIsoDate(raw: unknown, campo: string): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: `El campo ${campo} debe tener formato YYYY-MM-DD.`,
      errors: [{ campo, mensaje: 'Formato YYYY-MM-DD requerido.' }],
    });
  }
  return raw.trim();
}

export function resolveValidatedOrigin(
  db: SycloxDatabase,
  actor: Actor,
  rawOrigin: unknown,
): { empresaId: string; origen: OrigenCotizacion } {
  if (!rawOrigin || typeof rawOrigin !== 'object' || Array.isArray(rawOrigin)) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'El origen de la cotización es obligatorio.',
      errors: [{ campo: 'origen', mensaje: 'Origen inválido.' }],
    });
  }

  const origin = rawOrigin as Record<string, unknown>;
  const tipo = typeof origin.tipo === 'string' ? origin.tipo.trim() : '';

  if (tipo === 'componente') {
    const componenteId = typeof origin.componenteId === 'string' ? origin.componenteId.trim() : '';
    const empresaId = typeof origin.empresaId === 'string' ? origin.empresaId.trim() : '';
    const errors: FieldError[] = [];
    if (!componenteId) errors.push({ campo: 'origen.componenteId', mensaje: 'Componente requerido.' });
    if (!empresaId) errors.push({ campo: 'origen.empresaId', mensaje: 'Empresa requerida.' });
    if (errors.length > 0) {
      throw new DomainError({
        status: 422,
        code: 'DATOS_INVALIDOS',
        detail: 'Faltan datos del origen por componente.',
        errors,
      });
    }

    const empresa = db.empresas.find((e) => e.id === empresaId && e.activa);
    if (!empresa) {
      throw new DomainError({
        status: 404,
        code: 'RECURSO_NO_DISPONIBLE',
        detail: 'La empresa indicada no está disponible.',
      });
    }
    assertEmpresaScope(actor, empresa.id);

    const comp =
      db.componentes.find((c) => c.id === componenteId) ??
      db.componentes.find((c) => c.numeroParteNormalizado === componenteId.toUpperCase());
    if (!comp) {
      throw new DomainError({
        status: 404,
        code: 'RECURSO_NO_DISPONIBLE',
        detail: 'El componente indicado no existe en el catálogo.',
      });
    }

    return {
      empresaId: empresa.id,
      origen: { tipo: 'componente', componenteId: comp.id, empresaId: empresa.id },
    };
  }

  if (tipo === 'solicitud') {
    const solicitudId = typeof origin.solicitudId === 'string' ? origin.solicitudId.trim() : '';
    if (!solicitudId) {
      throw new DomainError({
        status: 422,
        code: 'DATOS_INVALIDOS',
        detail: 'El identificador de la solicitud es obligatorio.',
        errors: [{ campo: 'origen.solicitudId', mensaje: 'Solicitud requerida.' }],
      });
    }

    const solicitud =
      db.solicitudes.find((s) => s.id === solicitudId) ??
      db.solicitudes.find((s) => s.codigo.toUpperCase() === solicitudId.toUpperCase());
    if (!solicitud) {
      throw new DomainError({
        status: 404,
        code: 'RECURSO_NO_DISPONIBLE',
        detail: 'La solicitud de origen no existe.',
      });
    }
    assertEmpresaScope(actor, solicitud.empresaId);

    const rawCompId = typeof origin.componenteId === 'string' ? origin.componenteId.trim() : '';
    let componenteId: string | undefined;
    if (rawCompId) {
      const comp =
        db.componentes.find((c) => c.id === rawCompId) ??
        db.componentes.find((c) => c.numeroParteNormalizado === rawCompId.toUpperCase());
      if (!comp) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'El componente vinculado no existe en el catálogo.',
        });
      }
      componenteId = comp.id;
    }

    return {
      empresaId: solicitud.empresaId,
      origen: componenteId
        ? { tipo: 'solicitud', solicitudId: solicitud.id, componenteId }
        : { tipo: 'solicitud', solicitudId: solicitud.id },
    };
  }

  throw new DomainError({
    status: 422,
    code: 'DATOS_INVALIDOS',
    detail: 'El tipo de origen debe ser componente o solicitud.',
    errors: [{ campo: 'origen.tipo', mensaje: 'Tipo inválido.' }],
  });
}

function toCotizacionResumen(db: SycloxDatabase, cot: CotizacionRecord): CotizacionResumen {
  const versionActual = db.versionesCotizacion.find((v) => v.id === cot.versionActualId);
  const empresa = db.empresas.find((e) => e.id === cot.empresaId);

  return {
    id: cot.id,
    codigo: cot.codigo,
    empresaId: cot.empresaId,
    empresaNombre: empresa?.nombre ?? cot.empresaId,
    origen: cot.origen,
    referenciaEmite: cot.referenciaEmite,
    estado: versionActual?.estado ?? 'borrador',
    versionActualId: cot.versionActualId,
    versionActualNumero: versionActual?.numero ?? 1,
    versionPublicadaId: cot.versionPublicadaId,
    actualizadaEn: cot.actualizadaEn,
  };
}

export async function calcularPreviewCotizacion(
  actor: Actor,
  body: { origen: unknown; datos: unknown },
) {
  requirePermission(actor, 'cotizaciones.editar');
  const db = await readState();
  resolveValidatedOrigin(db, actor, body.origen);
  const { calculo } = calcularCotizacion(body.datos);
  return calculo;
}

export async function listarCotizaciones(
  actor: Actor,
  filters: { estado?: string; solicitudId?: string; componenteId?: string },
  pagination: PaginationParams,
): Promise<{ items: CotizacionResumen[]; meta: PaginationMeta }> {
  requireAnyPermission(actor, ['cotizaciones.leer', 'cotizaciones.revisar']);
  const db = await readState();

  const estado = filters.estado?.trim() || '';
  const solicitudId = filters.solicitudId?.trim() || '';
  const componenteId = filters.componenteId?.trim() || '';

  const filtered = db.cotizaciones
    .filter((cot) => {
      if (!canAccessEmpresa(actor, cot.empresaId)) return false;
      const versionActual = db.versionesCotizacion.find((v) => v.id === cot.versionActualId);
      const currentState = versionActual?.estado ?? 'borrador';
      if (estado && currentState !== estado) return false;
      if (
        solicitudId &&
        !(cot.origen.tipo === 'solicitud' && cot.origen.solicitudId === solicitudId)
      ) {
        return false;
      }
      if (componenteId) {
        const hasComp =
          (cot.origen.tipo === 'componente' && cot.origen.componenteId === componenteId) ||
          (cot.origen.tipo === 'solicitud' && cot.origen.componenteId === componenteId);
        if (!hasComp) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateCmp = b.actualizadaEn.localeCompare(a.actualizadaEn);
      if (dateCmp !== 0) return dateCmp;
      return b.id.localeCompare(a.id);
    })
    .map((cot) => toCotizacionResumen(db, cot));

  return paginateSlice(filtered, pagination);
}

export async function crearCotizacion(
  actor: Actor,
  body: {
    origen: unknown;
    datos: unknown;
    fechaPropuesta?: unknown;
    referenciaEmite?: unknown;
  },
  idempotencyKey: string | null,
) {
  requirePermission(actor, 'cotizaciones.editar');
  const fechaPropuesta = assertValidOptionalIsoDate(body.fechaPropuesta, 'fechaPropuesta');
  const referenciaEmite =
    typeof body.referenciaEmite === 'string' ? body.referenciaEmite.trim() || null : null;

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: '/api/v1/cotizaciones',
    idempotencyKey,
    payloadHash: hashPayload({
      origen: body.origen,
      datos: body.datos,
      fechaPropuesta,
      referenciaEmite,
    }),
    execute: (db) => {
      const { empresaId, origen } = resolveValidatedOrigin(db, actor, body.origen);
      const { datos, calculo } = calcularCotizacion(body.datos);
      const now = new Date().toISOString();

      db.contadores.cotizacion += 1;
      const cotizacionId = `cot-${randomUUID()}`;
      const versionId = `ver-${randomUUID()}`;
      const codigo = `COT-2026-${String(db.contadores.cotizacion).padStart(4, '0')}`;

      const version: VersionCotizacionRecord = {
        id: versionId,
        cotizacionId,
        numero: 1,
        estado: 'borrador',
        fechaPropuesta,
        datos,
        calculo,
        enviadaPor: null,
        enviadaEn: null,
        creadaPor: actor.usuarioId,
        creadaEn: now,
      };

      const cotizacion: CotizacionRecord = {
        id: cotizacionId,
        codigo,
        empresaId,
        origen,
        referenciaEmite,
        versionActualId: versionId,
        versionPublicadaId: null,
        creadaPor: actor.usuarioId,
        creadaEn: now,
        actualizadaEn: now,
      };

      db.cotizaciones.push(cotizacion);
      db.versionesCotizacion.push(version);

      return {
        status: 201,
        location: `/api/v1/cotizaciones/${cotizacion.id}`,
        data: {
          cotizacion: toCotizacionResumen(db, cotizacion),
          version,
        },
      };
    },
  });
}

export async function obtenerCotizacion(
  actor: Actor,
  cotizacionIdOrCodigo: string,
): Promise<CotizacionDetalle> {
  requireAnyPermission(actor, ['cotizaciones.leer', 'cotizaciones.revisar']);
  const db = await readState();
  const cot = findCotizacionByIdOrCodigo(db, cotizacionIdOrCodigo);
  if (!cot) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La cotización solicitada no existe.',
    });
  }
  assertEmpresaScope(actor, cot.empresaId);

  const resumen = toCotizacionResumen(db, cot);
  const versiones = db.versionesCotizacion
    .filter((v) => v.cotizacionId === cot.id)
    .sort((a, b) => b.numero - a.numero)
    .map((v) => ({
      id: v.id,
      numero: v.numero,
      estado: v.estado,
      fechaPropuesta: v.fechaPropuesta,
      creadaEn: v.creadaEn,
      importeTotal: v.calculo.importeTotal,
      moneda: v.calculo.moneda,
    }));

  const pubActiva = cot.versionPublicadaId
    ? db.publicacionesCotizacion.find(
        (p) => p.cotizacionId === cot.id && p.versionId === cot.versionPublicadaId && p.activa,
      )
    : null;

  return {
    ...resumen,
    versiones,
    versionPublicada: pubActiva
      ? {
          id: pubActiva.id,
          versionId: pubActiva.versionId,
          numero: pubActiva.vista.versionPublicada,
          importeTotal: pubActiva.vista.importeTotal,
          moneda: pubActiva.vista.moneda,
          fechaAprobada: pubActiva.vista.fechaAprobada,
        }
      : null,
  };
}

export async function obtenerVersionCotizacion(
  actor: Actor,
  cotizacionIdOrCodigo: string,
  versionId: string,
): Promise<VersionCotizacionRecord> {
  requireAnyPermission(actor, ['cotizaciones.leer', 'cotizaciones.revisar']);
  const db = await readState();
  const cot = findCotizacionByIdOrCodigo(db, cotizacionIdOrCodigo);
  if (!cot) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La cotización solicitada no existe.',
    });
  }
  assertEmpresaScope(actor, cot.empresaId);

  const version = db.versionesCotizacion.find(
    (v) => v.id === versionId && v.cotizacionId === cot.id,
  );
  if (!version) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La versión solicitada no pertenece a esta cotización.',
    });
  }
  return version;
}

export async function crearVersionCotizacion(
  actor: Actor,
  cotizacionIdOrCodigo: string,
  body: {
    versionBaseId: unknown;
    datos: unknown;
    fechaPropuesta?: unknown;
  },
  idempotencyKey: string | null,
) {
  requirePermission(actor, 'cotizaciones.editar');
  const versionBaseId = typeof body.versionBaseId === 'string' ? body.versionBaseId.trim() : '';
  if (!versionBaseId) {
    throw new DomainError({
      status: 422,
      code: 'DATOS_INVALIDOS',
      detail: 'El identificador versionBaseId es obligatorio.',
      errors: [{ campo: 'versionBaseId', mensaje: 'Campo requerido.' }],
    });
  }
  const fechaPropuesta = assertValidOptionalIsoDate(body.fechaPropuesta, 'fechaPropuesta');

  const preDb = await readState();
  const preCot = findCotizacionByIdOrCodigo(preDb, cotizacionIdOrCodigo);
  if (!preCot) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La cotización solicitada no existe.',
    });
  }
  assertEmpresaScope(actor, preCot.empresaId);

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: `/api/v1/cotizaciones/${preCot.id}/versiones`,
    idempotencyKey,
    payloadHash: hashPayload({ versionBaseId, datos: body.datos, fechaPropuesta }),
    execute: (db) => {
      const cot = db.cotizaciones.find((c) => c.id === preCot.id);
      if (!cot) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'La cotización solicitada no existe.',
        });
      }
      assertEmpresaScope(actor, cot.empresaId);

      if (cot.versionActualId !== versionBaseId) {
        throw new DomainError({
          status: 409,
          code: 'VERSION_DESACTUALIZADA',
          detail: 'La cotización ya tiene una versión más reciente. Recarga antes de guardar.',
        });
      }

      const existingVersions = db.versionesCotizacion.filter((v) => v.cotizacionId === cot.id);
      const nextNumero =
        existingVersions.reduce((max, item) => (item.numero > max ? item.numero : max), 0) + 1;

      const { datos, calculo } = calcularCotizacion(body.datos);
      const now = new Date().toISOString();

      const nextVersion: VersionCotizacionRecord = {
        id: `ver-${randomUUID()}`,
        cotizacionId: cot.id,
        numero: nextNumero,
        estado: 'borrador',
        fechaPropuesta,
        datos,
        calculo,
        enviadaPor: null,
        enviadaEn: null,
        creadaPor: actor.usuarioId,
        creadaEn: now,
      };

      // Conservar intactas las decisiones de B y la publicación vigente anterior
      db.versionesCotizacion.push(nextVersion);
      cot.versionActualId = nextVersion.id;
      cot.actualizadaEn = now;

      return {
        status: 201,
        location: `/api/v1/cotizaciones/${cot.id}/versiones/${nextVersion.id}`,
        data: nextVersion,
      };
    },
  });
}

export async function enviarVersionARevision(
  actor: Actor,
  cotizacionIdOrCodigo: string,
  versionId: string,
  idempotencyKey: string | null,
) {
  requirePermission(actor, 'cotizaciones.enviar_revision');

  const preDb = await readState();
  const preCot = findCotizacionByIdOrCodigo(preDb, cotizacionIdOrCodigo);
  if (!preCot) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La cotización solicitada no existe.',
    });
  }
  assertEmpresaScope(actor, preCot.empresaId);

  return runIdempotentTransaction({
    actorId: actor.usuarioId,
    ambito: actor.ambito,
    method: 'POST',
    resourceKey: `/api/v1/cotizaciones/${preCot.id}/versiones/${versionId}/envios-a-revision`,
    idempotencyKey,
    payloadHash: hashPayload({ cotizacionId: preCot.id, versionId }),
    execute: (db) => {
      const cot = db.cotizaciones.find((c) => c.id === preCot.id);
      if (!cot) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'La cotización solicitada no existe.',
        });
      }
      assertEmpresaScope(actor, cot.empresaId);

      const version = db.versionesCotizacion.find(
        (v) => v.id === versionId && v.cotizacionId === cot.id,
      );
      if (!version) {
        throw new DomainError({
          status: 404,
          code: 'RECURSO_NO_DISPONIBLE',
          detail: 'La versión indicada no pertenece a esta cotización.',
        });
      }

      if (cot.versionActualId !== version.id || version.estado !== 'borrador') {
        throw new DomainError({
          status: 409,
          code: 'ESTADO_NO_PERMITE',
          detail:
            cot.versionActualId !== version.id
              ? 'La versión fue desplazada por una revisión más reciente.'
              : 'Solo se puede enviar a revisión el borrador vigente.',
        });
      }

      const now = new Date().toISOString();
      version.estado = 'pendiente_revision';
      version.enviadaPor = actor.usuarioId;
      version.enviadaEn = now;
      cot.actualizadaEn = now;

      return {
        status: 201,
        data: {
          versionId: version.id,
          estado: version.estado,
          enviadoEn: now,
        },
      };
    },
  });
}

export function canViewQuotes(actor: Actor): boolean {
  return hasAnyPermission(actor, ['cotizaciones.leer', 'cotizaciones.revisar']);
}
