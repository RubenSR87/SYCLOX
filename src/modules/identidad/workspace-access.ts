import type { Ambito, PermisoCodigo } from '@/server/db/types';

export function workspaceEntry(ambito: Ambito) {
  return ambito === 'cliente' ? '/portal' : '/modulos';
}

const quoteRead = ['cotizaciones.leer', 'cotizaciones.revisar'] as const;

export const internalPagePermissions = {
  '/modulos': null,
  '/inicio': ['produccion.resumen.leer'],
  '/catalogo': ['catalogo.leer'],
  '/catalogo/nuevo': ['catalogo.crear'],
  '/catalogo/[parte]/editar': ['catalogo.editar'],
  '/comercial': ['comercial.solicitudes.leer', ...quoteRead, 'cotizaciones.editar'],
  '/comercial/solicitudes': ['comercial.solicitudes.leer'],
  '/comercial/cotizaciones': quoteRead,
  '/comercial/cotizaciones/nueva': ['cotizaciones.editar'],
  '/comercial/aprobaciones': ['cotizaciones.revisar'],
  '/produccion': ['ordenes.leer'],
  '/produccion/planta': ['produccion.asignaciones.leer'],
  '/produccion/recorrido': ['ordenes.leer'],
  '/produccion/nueva-orden': ['ordenes.crear'],
  '/produccion/[orden]/editar': ['ordenes.editar'],
  '/produccion/[orden]/programacion': ['produccion.programacion.leer'],
  '/produccion/[orden]/avances': ['produccion.avances.leer'],
  '/produccion/[orden]/recepcion': ['produccion.recepciones.leer'],
  '/produccion/recepciones': ['produccion.recepciones.leer'],
  '/calidad': ['calidad.inspecciones.leer'],
  '/calidad/inspecciones/nueva': ['calidad.inspecciones.crear'],
  '/materiales': ['materiales.consumos.leer'],
  '/posventa': ['posventa.reportes.leer'],
  '/posventa/nuevo': ['posventa.reportes.crear'],
  // La administración de cuentas requiere una capacidad propia aún sin definir.
  '/administracion': [],
} satisfies Record<string, readonly PermisoCodigo[] | null>;

export type InternalPage = keyof typeof internalPagePermissions;

export function canOpenInternalPage(route: InternalPage, permisos: readonly string[]) {
  const required: readonly PermisoCodigo[] | null = internalPagePermissions[route];
  return required === null || required.some((permiso) => permisos.includes(permiso));
}
