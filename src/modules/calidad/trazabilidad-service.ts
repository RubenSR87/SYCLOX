import { requireScopedOrder } from '@/modules/produccion/orders-service';
import type { Actor } from '@/server/auth/actor';
import { canAccessEmpresa, hasPermission, requirePermission } from '@/server/auth/guards';
import { readState } from '@/server/db/storage';
import { DomainError } from '@/server/http/problem';
import { paginateSlice, type PaginationParams } from '@/server/http/response';
import type { EventoTrazabilidad } from './quality-port';

export async function trazabilidad(actor: Actor, query: URLSearchParams, pagination: PaginationParams) {
  requirePermission(actor, 'trazabilidad.leer');
  const orderKey = query.get('ordenId')?.trim();
  const componentId = query.get('componenteId')?.trim();
  if (Boolean(orderKey) === Boolean(componentId)) {
    throw new DomainError({ status: 422, code: 'DATOS_INVALIDOS', detail: 'Indica una orden o un componente.' });
  }
  const db = await readState();
  if (componentId && !db.componentes.some((row) => row.id === componentId)) {
    throw new DomainError({ status: 404, code: 'RECURSO_NO_DISPONIBLE', detail: 'Componente no disponible.' });
  }
  const orders = orderKey ? [requireScopedOrder(db, actor, orderKey)] :
    db.ordenes.filter((row) => row.componenteId === componentId && canAccessEmpresa(actor, row.empresaId));
  const ids = new Set(orders.map((row) => row.id));
  const operations = db.operaciones.filter((row) => ids.has(row.ordenId));
  const operationsById = new Map(operations.map((row) => [row.id, row]));
  const events: EventoTrazabilidad[] = [];
  function add(tipo: string, recursoId: string, ocurridoEn: string, referencia: string, estado?: string) {
    events.push({ id: `${tipo}:${recursoId}`, tipo, recursoId, ocurridoEn, referencia, estado });
  }
  if (hasPermission(actor, 'ordenes.leer')) {
    for (const row of orders) add('orden', row.id, row.creadaEn, row.numeroOrden, row.estado);
  }
  if (hasPermission(actor, 'produccion.programacion.leer')) {
    for (const row of operations) add('operacion', row.id, row.inicio ?? row.fecha, `Operación ${row.secuencia}`);
  }
  if (hasPermission(actor, 'produccion.avances.leer')) {
    const supervises = hasPermission(actor, 'produccion.supervision.leer') || hasPermission(actor, 'produccion.programar') || hasPermission(actor, 'produccion.avances.ajustar');
    const visible = (id: string) => {
      const operation = operationsById.get(id);
      return operation && (supervises || operation.operarioId === actor.usuarioId);
    };
    for (const row of db.eventosOperacion ?? []) {
      if (visible(row.operacionId)) add('evento_operacion', row.id, row.ocurridoEn, row.tipo);
    }
    for (const row of db.avances) {
      if (visible(row.operacionId)) add('avance', row.id, row.fechaEjecucion, `${row.cantidadEfectiva} uds.`);
    }
  }
  if (hasPermission(actor, 'materiales.consumos.leer')) {
    for (const row of db.consumos ?? []) {
      if (ids.has(row.ordenId)) add('consumo', row.id, row.fecha, `${row.cantidadEfectiva} ${row.unidad} · ${row.materialNombre}`);
    }
  }
  if (hasPermission(actor, 'calidad.inspecciones.leer')) {
    const inspections = db.inspecciones.filter((row) => row.ordenId ? ids.has(row.ordenId) : row.componenteId === componentId);
    const inspectionIds = new Set(inspections.map((row) => row.id));
    for (const row of inspections) add('inspeccion_calidad', row.id, row.fecha, row.loteCodigo ?? row.id, row.resultado);
    for (const row of db.regularizaciones ?? []) {
      if (inspectionIds.has(row.inspeccionId)) add('regularizacion', row.id, row.creadaEn, row.inspeccionId, row.resultado);
    }
    for (const row of db.liberaciones ?? []) {
      if (ids.has(row.ordenId)) add('liberacion', row.id, row.creadaEn, row.loteCodigo);
    }
  }
  if (hasPermission(actor, 'produccion.recepciones.leer')) {
    for (const row of db.recepciones ?? []) {
      if (ids.has(row.ordenId)) add('recepcion_interna', row.id, row.recibidaEn, row.referencia);
    }
  }
  return paginateSlice(events.sort((a, b) => a.ocurridoEn.localeCompare(b.ocurridoEn) || a.id.localeCompare(b.id)), pagination);
}
