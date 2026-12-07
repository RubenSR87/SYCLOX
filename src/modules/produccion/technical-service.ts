import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Actor } from '@/server/auth/actor';
import { requirePermission } from '@/server/auth/guards';
import { getFilesDir, readState, withTransaction } from '@/server/db/storage';
import type { SycloxDatabase } from '@/server/db/types';
import { DomainError } from '@/server/http/problem';
import { requireScopedOrder } from './orders-service';

function fail(status: number, detail: string): never {
  const code = status === 404 ? 'RECURSO_NO_DISPONIBLE' : status === 409 ? 'CONFLICTO_REVISION' : 'DATOS_INVALIDOS';
  throw new DomainError({ status, code, detail });
}

export async function listTechnical(actor: Actor, key: string) {
  requirePermission(actor, 'produccion.instrucciones.leer');
  const db = await readState();
  const order = requireScopedOrder(db, actor, key);
  const component = db.componentes.find((item) => item.id === order.componenteId);
  const preparations = (db.preparacionesTecnicas ?? []).filter((item) => item.ordenId === order.id)
    .map(({ archivoId, historial, ...item }) => ({
      ...item,
      documento: db.archivos.find((file) => file.id === archivoId)?.nombreSeguro ?? 'Documento no disponible',
      historial: historial.map((entry) => ({
        ...entry,
        actorNombre: db.usuarios.find((u) => u.id === entry.actorId)?.nombre ?? entry.actorId,
      })),
    }));
  const operations = db.operaciones
    .filter((item) => item.ordenId === order.id)
    .sort((a, b) => a.secuencia - b.secuencia)
    .map((item) => ({
      id: item.id,
      secuencia: item.secuencia,
      procesoNombre: db.procesos.find((p) => p.id === item.procesoId)?.nombre ?? item.procesoId,
      maquinaNombre: db.maquinas.find((m) => m.id === item.maquinaId)?.nombre ?? item.maquinaId,
      operarioNombre: db.usuarios.find((u) => u.id === item.operarioId)?.nombre ?? item.operarioId,
    }));
  return {
    orden: order.numeroOrden,
    estadoOrden: order.estado,
    componente: component?.numeroParte ?? order.componenteId,
    componenteNombre: component?.nombre ?? order.componenteId,
    planoVigente: component?.planoVigente?.revision ?? null,
    preparations,
    operations,
    bindings: (db.instruccionesOperacion ?? []).filter((item) => preparations.some((prep) => prep.id === item.preparacionId)),
  };
}

function scopedPreparation(db: SycloxDatabase, actor: Actor, id: string) {
  const item = db.preparacionesTecnicas?.find((entry) => entry.id === id);
  if (!item) fail(404, 'Revisión no disponible.');
  const order = requireScopedOrder(db, actor, item.ordenId);
  return { item, order };
}

export async function technicalCommand(actor: Actor, input: Record<string, unknown>) {
  const { accion, orden, revisionId, operacionId, version } = input;
  if (accion !== 'crear' && accion !== 'enviar' && accion !== 'aprobar' && accion !== 'vincular') {
    fail(422, 'Acción de preparación desconocida.');
  }
  requirePermission(actor, accion === 'crear' || accion === 'enviar'
    ? 'produccion.instrucciones.editar' : 'produccion.instrucciones.vincular');

  return withTransaction((db) => {
    const audit = { accion, actorId: actor.usuarioId, fecha: new Date().toISOString() };
    if (accion === 'crear') {
      if (typeof orden !== 'string') fail(422, 'Indica la orden.');
      const order = requireScopedOrder(db, actor, orden);
      if (order.estado === 'entregada') fail(409, 'La orden está cerrada.');
      const component = db.componentes.find((item) => item.id === order.componenteId);
      const plano = component?.planoVigente;
      const file = plano && db.archivos.find((item) => item.id === plano.archivoId && item.tipoMime === 'application/pdf');
      if (!plano || !file || !db.vinculosArchivos.some((link) =>
        link.confirmado && link.archivoId === file.id && link.tipoRecurso === 'plano_componente' &&
        link.recursoId === order.componenteId && (link.empresaId === null || link.empresaId === order.empresaId))) {
        fail(404, 'La orden no dispone de un plano PDF confirmado en el catálogo.');
      }
      const items = db.preparacionesTecnicas ??= [];
      if (items.some((item) => item.ordenId === order.id && item.revision === plano.revision && item.archivoId === file.id)) {
        fail(409, 'Esta revisión del plano ya está asociada a la orden.');
      }
      const id = randomUUID();
      items.push({ id, ordenId: order.id, componenteId: order.componenteId, revision: plano.revision,
        archivoId: file.id, estado: 'pendiente', version: 1, historial: [audit] });
      return { id, version: 1 };
    }

    if (typeof revisionId !== 'string') fail(422, 'Indica la revisión.');
    const { item, order } = scopedPreparation(db, actor, revisionId);
    if (item.version !== version || order.estado === 'entregada') fail(409, 'La revisión cambió o la orden está cerrada.');
    if (accion === 'enviar' && item.estado === 'pendiente') item.estado = 'en_revision';
    else if (accion === 'aprobar' && item.estado === 'en_revision') item.estado = 'aprobada';
    else if (accion === 'vincular' && item.estado === 'aprobada') {
      const operation = db.operaciones.find((row) => row.id === operacionId && row.ordenId === order.id);
      if (!operation) fail(404, 'Operación no disponible para esta orden.');
      const links = db.instruccionesOperacion ??= [];
      if (operation.tieneAvances || db.eventosOperacion?.some((event) => event.operacionId === operation.id) ||
          links.some((row) => row.operacionId === operation.id)) {
        fail(409, 'La operación ya tiene una revisión fija o historial de ejecución.');
      }
      links.push({ operacionId: operation.id, preparacionId: item.id, actorId: actor.usuarioId, fecha: audit.fecha });
    } else fail(409, 'La revisión no admite esta transición.');
    item.historial.push(audit);
    return { id: item.id, version: ++item.version };
  });
}

export async function technicalDocument(actor: Actor, id: string, operationId?: string) {
  requirePermission(actor, operationId ? 'catalogo.planos.asignados.leer' : 'produccion.instrucciones.leer');
  const db = await readState();
  const { item, order } = scopedPreparation(db, actor, id);
  if (operationId && (item.estado !== 'aprobada' || order.estado === 'entregada' ||
      !db.operaciones.some((operation) => operation.id === operationId && operation.ordenId === order.id &&
        operation.operarioId === actor.usuarioId) ||
      !db.instruccionesOperacion?.some((link) => link.operacionId === operationId && link.preparacionId === id))) {
    fail(404, 'Documento no vinculado a tu operación.');
  }
  const file = db.archivos.find((entry) => entry.id === item.archivoId && entry.tipoMime === 'application/pdf');
  if (!file || !/^[\w.-]+\.pdf$/i.test(file.claveAlmacenamiento)) fail(404, 'Documento no disponible.');
  const bytes = await readFile(join(getFilesDir(), file.claveAlmacenamiento)).catch(() => null);
  if (!bytes) fail(404, 'Documento no disponible.');
  return bytes;
}
