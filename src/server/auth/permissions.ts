import type { PerfilCodigo, PermisoCodigo, UsuarioRecord } from '../db/types';

const PERFIL_PERMISOS: Record<PerfilCodigo, readonly PermisoCodigo[]> = {
  propietario: [
    'catalogo.leer',
    'catalogo.crear',
    'catalogo.editar',
    'catalogo.planos.leer',
    'catalogo.planos.editar',
    'ordenes.leer',
    'ordenes.crear',
    'ordenes.editar',
    'ordenes.entregar',
    'pedidos.registrar',
    'comercial.solicitudes.leer',
    'comercial.solicitudes.crear',
    'cotizaciones.leer',
    'cotizaciones.editar',
    'cotizaciones.enviar_revision',
    'cotizaciones.revisar',
    'cotizaciones.decidir',
    'cotizaciones.publicar',
    'produccion.programacion.leer',
    'produccion.programar',
    'produccion.programar.conflicto',
    'produccion.asignaciones.leer',
    'produccion.avances.leer',
    'produccion.avances.crear',
    'produccion.avances.ajustar',
    'produccion.eventos.crear',
    'produccion.supervision.leer',
    'produccion.resumen.leer',
    'produccion.recepciones.leer',
    'produccion.recepciones.crear',
    'calidad.inspecciones.leer',
    'calidad.inspecciones.crear',
    'calidad.certificados.leer',
    'calidad.certificados.editar',
    'calidad.regularizar',
    'calidad.liberar',
    'trazabilidad.leer',
    'materiales.consumos.leer',
    'materiales.consumos.crear',
    'materiales.consumos.ajustar',
    'posventa.reportes.leer',
    'posventa.reportes.crear',
    'posventa.reportes.vincular',
    'posventa.evaluaciones.leer',
    'posventa.evaluaciones.crear',
    'identidad.usuarios.leer',
    'identidad.roles.administrar',
  ],
  materiales_consulta: ['materiales.consumos.leer'],
  comercial_consulta: ['comercial.solicitudes.leer', 'cotizaciones.leer'],
  admin_interno: [
    'catalogo.leer',
    'catalogo.crear',
    'catalogo.editar',
    'catalogo.planos.leer',
    'catalogo.planos.editar',
    'ordenes.leer',
    'ordenes.crear',
    'ordenes.editar',
    'ordenes.entregar',
    'pedidos.registrar',
    'cotizaciones.leer',
    'cotizaciones.editar',
    'cotizaciones.enviar_revision',
    'cotizaciones.revisar',
    'cotizaciones.decidir',
    'cotizaciones.publicar',
    'produccion.programacion.leer',
    'produccion.programar',
    'produccion.programar.conflicto',
    'produccion.asignaciones.leer',
    'produccion.avances.leer',
    'produccion.avances.crear',
    'produccion.avances.ajustar',
    'produccion.eventos.crear',
    'produccion.recepciones.leer',
    'produccion.recepciones.crear',
    'produccion.resumen.leer',
    'calidad.inspecciones.leer',
    'calidad.inspecciones.crear',
    'calidad.certificados.leer',
    'calidad.certificados.editar',
    'calidad.regularizar',
    'calidad.liberar',
    'trazabilidad.leer',
    'materiales.consumos.leer',
    'materiales.consumos.crear',
    'materiales.consumos.ajustar',
    'comercial.solicitudes.leer',
    'posventa.reportes.leer',
    'posventa.reportes.crear',
    'posventa.reportes.vincular',
    'posventa.evaluaciones.leer',
    'posventa.evaluaciones.crear',
    'identidad.roles.administrar',
  ],
  consulta_tecnica_sin_planos: [
    'catalogo.leer',
    'ordenes.leer',
    'cotizaciones.leer',
    'produccion.programacion.leer',
    'produccion.resumen.leer',
    'comercial.solicitudes.leer',
  ],
  operario_planta: [
    'catalogo.planos.asignados.leer',
    'ordenes.asignadas.leer',
    'produccion.asignaciones.leer',
    'produccion.avances.leer',
    'produccion.avances.crear',
    'produccion.eventos.crear',
  ],
  direccion: ['produccion.resumen.leer', 'trazabilidad.leer', 'ordenes.leer'],
  planeamiento_pcp: ['ordenes.leer', 'ordenes.crear', 'ordenes.editar', 'produccion.programacion.leer', 'produccion.programar'],
  preparacion_tecnica: ['catalogo.leer', 'catalogo.planos.leer'],
  calidad: ['calidad.inspecciones.leer', 'calidad.inspecciones.crear', 'calidad.certificados.leer', 'calidad.certificados.editar', 'calidad.liberar', 'trazabilidad.leer'],
  materiales_logistica: [
    'materiales.consumos.leer',
    'materiales.consumos.crear',
    'materiales.consumos.ajustar',
    'produccion.recepciones.leer',
    'produccion.recepciones.crear',
  ],
  comercial: [
    'comercial.solicitudes.leer',
    'comercial.solicitudes.crear',
    'cotizaciones.leer',
    'cotizaciones.editar',
    'cotizaciones.enviar_revision',
    'cotizaciones.publicar',
  ],
  administracion: [],
  revisor_comercial: [
    'catalogo.leer',
    'comercial.solicitudes.leer',
    'cotizaciones.leer',
    'cotizaciones.revisar',
    'cotizaciones.decidir',
    'cotizaciones.publicar',
  ],
  cliente_portal: [
    'portal.solicitudes.leer',
    'portal.solicitudes.crear',
    'portal.cotizaciones.leer',
    'portal.pedidos.leer',
    'portal.reportes.leer',
    'portal.reportes.crear',
  ],
};

export function resolveEffectivePermissions(usuario: UsuarioRecord): PermisoCodigo[] {
  const portal = usuario.ambito === 'cliente';
  const base = new Set<PermisoCodigo>();
  for (const perfil of [usuario.perfil, ...(usuario.perfilesAdicionales ?? [])]) {
    if ((perfil === 'cliente_portal') === portal) {
      for (const permiso of getPermissionsMapForProfile(perfil)) {
        base.add(permiso);
      }
    }
  }
  for (const extra of usuario.permisosExtra) {
    if (extra.startsWith('portal.') === portal) base.add(extra);
  }
  for (const denied of usuario.permisosDenegados) {
    base.delete(denied);
  }
  return Array.from(base).sort();
}

export function getPermissionsMapForProfile(perfil: PerfilCodigo): readonly PermisoCodigo[] {
  return PERFIL_PERMISOS[perfil] ?? [];
}
