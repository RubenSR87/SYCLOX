import type { Actor } from '@/server/auth/actor';
import {
  assertEmpresaScope,
  canAccessEmpresa,
  hasPermission,
  requireActorWithAmbito,
  requirePermission,
} from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import type { ComponenteRecord, SycloxDatabase } from '@/server/db/types';
import { toArchivoPublico, type ArchivoPublico } from '@/server/files/file-service';
import { paginateSlice, type PaginationMeta, type PaginationParams } from '@/server/http/response';
import { DomainError } from '@/server/http/problem';

export interface ComponenteResumen {
  id: string;
  numeroParte: string;
  nombre: string;
  descripcion: string;
  materialId: string;
  materialNombre: string;
  procesoIds: string[];
  procesoNombres: string[];
  foto: string;
}

export interface PlanoPublico {
  revision: string;
  archivo: ArchivoPublico;
}

export interface ComponenteDetalle {
  id: string;
  numeroParte: string;
  nombre: string;
  descripcion: string;
  materialId: string;
  materialNombre: string;
  dimensiones: { nombre: string; valor: string; unidad: string }[];
  procesoIds: string[];
  procesoNombres: string[];
  foto: string;
  version: number;
  planoVigente: PlanoPublico | null;
  tienePlanoRegistrado: boolean;
  puedeLeerPlano: boolean;
}

export interface AntecedenteComponente {
  id: string;
  tipo: 'cotizacion' | 'fabricacion';
  referencia: string;
  fecha: string;
  detalle: string;
  enlace: string;
}

function normalizeSearch(value: string): string {
  return value
    .toLocaleLowerCase('es-PE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function normalizePartNumber(value: string): string {
  return value.trim().toUpperCase();
}

function findComponenteByIdOrPart(db: SycloxDatabase, key: string): ComponenteRecord | null {
  const byId = db.componentes.find((c) => c.id === key);
  if (byId) return byId;
  const normalized = normalizePartNumber(key);
  return db.componentes.find((c) => c.numeroParteNormalizado === normalized) ?? null;
}

function resolveMaterialName(db: SycloxDatabase, materialId: string): string {
  return db.materiales.find((m) => m.id === materialId)?.nombre ?? materialId;
}

function resolveProcessNames(db: SycloxDatabase, procesoIds: string[]): string[] {
  return procesoIds.map((id) => db.procesos.find((p) => p.id === id)?.nombre ?? id);
}

export async function listarOpcionesCatalogo(actor: Actor) {
  requirePermission(actor, 'catalogo.leer');
  const db = await readState();
  return {
    materiales: db.materiales.map((m) => ({ id: m.id, nombre: m.nombre, codigo: m.codigo })),
    procesos: db.procesos.map((p) => ({ id: p.id, nombre: p.nombre })),
  };
}

export async function listarComponentes(
  actor: Actor,
  filters: {
    q?: string;
    materialId?: string;
    procesoId?: string;
  },
  pagination: PaginationParams,
): Promise<{
  items: ComponenteResumen[];
  meta: PaginationMeta;
  opciones: {
    materiales: { id: string; nombre: string; codigo: string }[];
    procesos: { id: string; nombre: string }[];
  };
}> {
  requirePermission(actor, 'catalogo.leer');
  const db = await readState();

  const q = normalizeSearch(filters.q ?? '');
  const materialId = filters.materialId?.trim() ?? '';
  const procesoId = filters.procesoId?.trim() ?? '';

  const filtered = db.componentes
    .filter((comp) => {
      if (q) {
        const haystack = normalizeSearch(`${comp.numeroParte} ${comp.nombre} ${comp.descripcion}`);
        if (!haystack.includes(q)) return false;
      }
      if (materialId && comp.materialId !== materialId) return false;
      if (procesoId && !comp.procesoIds.includes(procesoId)) return false;
      return true;
    })
    .sort((a, b) => {
      const partCmp = a.numeroParteNormalizado.localeCompare(b.numeroParteNormalizado, 'es');
      if (partCmp !== 0) return partCmp;
      return a.id.localeCompare(b.id);
    })
    .map<ComponenteResumen>((comp) => ({
      id: comp.id,
      numeroParte: comp.numeroParte,
      nombre: comp.nombre,
      descripcion: comp.descripcion,
      materialId: comp.materialId,
      materialNombre: resolveMaterialName(db, comp.materialId),
      procesoIds: [...comp.procesoIds],
      procesoNombres: resolveProcessNames(db, comp.procesoIds),
      foto: comp.foto,
    }));

  const paged = paginateSlice(filtered, pagination);

  return {
    items: paged.items,
    meta: paged.meta,
    opciones: {
      materiales: db.materiales.map((m) => ({ id: m.id, nombre: m.nombre, codigo: m.codigo })),
      procesos: db.procesos.map((p) => ({ id: p.id, nombre: p.nombre })),
    },
  };
}

export async function obtenerComponente(
  actor: Actor,
  componenteIdOrParte: string,
): Promise<ComponenteDetalle> {
  requirePermission(actor, 'catalogo.leer');
  const db = await readState();
  const comp = findComponenteByIdOrPart(db, componenteIdOrParte);

  if (!comp) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El componente solicitado no existe en el catálogo.',
    });
  }

  const puedeLeerPlano = hasPermission(actor, 'catalogo.planos.leer');
  let planoVigente: PlanoPublico | null = null;

  if (puedeLeerPlano && comp.planoVigente) {
    const archivo = db.archivos.find((a) => a.id === comp.planoVigente?.archivoId);
    const linkConfirmed = db.vinculosArchivos.some(
      (v) =>
        v.archivoId === comp.planoVigente?.archivoId &&
        v.recursoId === comp.id &&
        v.confirmado,
    );
    if (archivo && linkConfirmed) {
      planoVigente = {
        revision: comp.planoVigente.revision,
        archivo: toArchivoPublico(archivo),
      };
    }
  }

  return {
    id: comp.id,
    numeroParte: comp.numeroParte,
    nombre: comp.nombre,
    descripcion: comp.descripcion,
    materialId: comp.materialId,
    materialNombre: resolveMaterialName(db, comp.materialId),
    dimensiones: comp.dimensiones.map((d) => ({ ...d })),
    procesoIds: [...comp.procesoIds],
    procesoNombres: resolveProcessNames(db, comp.procesoIds),
    foto: comp.foto,
    version: comp.version,
    planoVigente,
    tienePlanoRegistrado: Boolean(comp.planoVigente),
    puedeLeerPlano,
  };
}

export async function listarHistorialComponente(
  actor: Actor,
  componenteIdOrParte: string,
  pagination: PaginationParams,
): Promise<{
  componenteId: string;
  items: AntecedenteComponente[];
  meta: PaginationMeta;
}> {
  requirePermission(actor, 'catalogo.leer');
  const db = await readState();
  const comp = findComponenteByIdOrPart(db, componenteIdOrParte);

  if (!comp) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El componente solicitado no existe en el catálogo.',
    });
  }

  const antecedentes: AntecedenteComponente[] = [];

  if (hasPermission(actor, 'ordenes.leer')) {
    for (const orden of db.ordenes) {
      if (orden.componenteId !== comp.id) continue;
      if (!canAccessEmpresa(actor, orden.empresaId)) continue;
      const empresa = db.empresas.find((e) => e.id === orden.empresaId)?.nombre ?? orden.empresaId;
      antecedentes.push({
        id: orden.id,
        tipo: 'fabricacion',
        referencia: orden.numeroOrden,
        fecha: orden.creadaEn.slice(0, 10),
        detalle: `Orden ${orden.numeroOrden} (${orden.cantidad} uds · estado ${orden.estado}) para ${empresa}.`,
        enlace: `/produccion/${orden.numeroOrden}`,
      });
    }
  }

  if (hasPermission(actor, 'cotizaciones.leer') || hasPermission(actor, 'cotizaciones.revisar')) {
    for (const cot of db.cotizaciones) {
      const matchesComponent =
        (cot.origen.tipo === 'componente' && cot.origen.componenteId === comp.id) ||
        (cot.origen.tipo === 'solicitud' && cot.origen.componenteId === comp.id);
      if (!matchesComponent) continue;
      if (!canAccessEmpresa(actor, cot.empresaId)) continue;

      const versionActual = db.versionesCotizacion.find((v) => v.id === cot.versionActualId);
      const empresa = db.empresas.find((e) => e.id === cot.empresaId)?.nombre ?? cot.empresaId;
      const fecha = (versionActual?.creadaEn ?? cot.creadaEn).slice(0, 10);

      antecedentes.push({
        id: cot.id,
        tipo: 'cotizacion',
        referencia: cot.codigo,
        fecha,
        detalle: `Cotización ${cot.codigo} v${versionActual?.numero ?? 1} (${versionActual?.estado ?? 'borrador'}) para ${empresa}.`,
        enlace: `/comercial/cotizaciones/${cot.id}`,
      });
    }
  }

  antecedentes.sort((a, b) => {
    const dateCmp = b.fecha.localeCompare(a.fecha);
    if (dateCmp !== 0) return dateCmp;
    return a.id.localeCompare(b.id);
  });

  const paged = paginateSlice(antecedentes, pagination);
  return {
    componenteId: comp.id,
    items: paged.items,
    meta: paged.meta,
  };
}

export async function requireInternalCatalogActor(): Promise<Actor> {
  return requireActorWithAmbito('interno');
}

export function assertComponenteExistsForScope(
  db: SycloxDatabase,
  componenteId: string,
  empresaId: string,
  actor: Actor,
): ComponenteRecord {
  assertEmpresaScope(actor, empresaId);
  const comp = db.componentes.find((c) => c.id === componenteId);
  if (!comp) {
    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'El componente seleccionado no existe.',
    });
  }
  return comp;
}
