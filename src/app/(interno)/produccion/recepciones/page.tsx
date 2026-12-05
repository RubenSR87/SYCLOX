import { Info, Truck } from 'lucide-react';
import Link from 'next/link';
import { buildOperationalStageFlow } from '@/modules/flujo/workflow-config';
import { listarResumenRecepcionesPorOrden } from '@/modules/calidad/quality-service';
import { estadoOrdenLabel, listarOrdenes } from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { Callout, EmptyState, PageHeading, Panel, RowLink, Status } from '@/ui/primitives';
import { parsePagination } from '@/server/http/response';

export const dynamic = 'force-dynamic';

export default async function ReceptionIndex({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const actor = await requireInternalPageAccess('/produccion/recepciones');
  const { pagina = '1' } = await searchParams;
  const page = parsePagination(new URLSearchParams({ pagina, limite: '50' }));
  const { items, meta } = await listarOrdenes(actor, {}, page, 'produccion.recepciones.leer');
  const resumenPorOrden = await listarResumenRecepcionesPorOrden(
    actor,
    items.map((item) => item.id),
  );
  const flow = buildOperationalStageFlow({
    activeStageId: 'recepcion',
    permisos: actor.permisos,
  });

  const listasParaRecepcion = items.filter((order) => (resumenPorOrden[order.id]?.unidadesDisponibles ?? 0) > 0);
  const enSeguimiento = items.filter((order) => (resumenPorOrden[order.id]?.unidadesDisponibles ?? 0) === 0);

  return (
    <>
      <PageHeading
        title="Recepción interna por lotes"
        description="Recepciona lotes liberados por Calidad, consulta sus saldos disponibles y genera la Guía de Remisión PDF."
      />
      <FlowStepper
        eyebrow="Flujo operativo HANEX"
        title="Recepción y Guía de Remisión PDF"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
      <div className="stack">
        <Callout title="¿De dónde salen los lotes y saldos disponibles?" icon={Info}>
          <strong>1. Planta</strong> cierra la última operación de la orden →{' '}
          <strong>2. Calidad</strong> inspecciona el lote y libera las unidades conformes →{' '}
          <strong>3. Recepción (Logística)</strong> ingresa el saldo liberado y emite la Guía de Remisión PDF.
        </Callout>

        <Panel
          title="Órdenes listas para recepción (con saldo liberado por Calidad)"
          icon={Truck}
          tools={<Status tone={listasParaRecepcion.length ? 'good' : 'neutral'}>{listasParaRecepcion.length}</Status>}
        >
          {listasParaRecepcion.length === 0 ? (
            <EmptyState title="Ninguna orden tiene saldo liberado pendiente ahora">
              Cuando Calidad libere un lote conforme aparecerá aquí para su recepción inmediata. Abajo puedes ver el estado de las órdenes activas y qué área falta por completar su paso.
            </EmptyState>
          ) : (
            <ul className="records">
              {listasParaRecepcion.map((order) => {
                const res = resumenPorOrden[order.id];
                return (
                  <li key={order.id}>
                    <div className="record-copy">
                      <strong className="code">
                        {order.numeroOrden} · {order.componenteNombre}
                      </strong>
                      <p>
                        {order.empresaNombre} · Liberado por: {res?.ultimoLiberadorNombre ?? 'Calidad'} · Recibido: {res?.unidadesRecibidas ?? 0} uds.
                      </p>
                    </div>
                    <div className="record-actions">
                      <Status tone="good">{res?.unidadesDisponibles ?? 0} uds. disponibles</Status>
                      <RowLink
                        href={`/produccion/${order.numeroOrden}/recepcion`}
                        label={`Recepcionar ${order.numeroOrden}`}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          title="Órdenes en seguimiento (Planta / Calidad)"
          tools={<Status>{enSeguimiento.length} / {meta.total}</Status>}
        >
          {enSeguimiento.length === 0 ? (
            <EmptyState title="Sin órdenes en espera">
              No hay órdenes adicionales visibles en tu ámbito.
            </EmptyState>
          ) : (
            <ul className="records">
              {enSeguimiento.map((order) => {
                const st = estadoOrdenLabel(order.estado);
                const res = resumenPorOrden[order.id];
                let dependencia = 'Esperando cierre de operación final en Planta';
                if (order.estado === 'entregada' || (res && res.lotesLiberados > 0 && res.unidadesDisponibles === 0)) {
                  dependencia = `Recepción completada (${res?.unidadesRecibidas ?? 0} uds. recibidas)`;
                } else if (order.estado === 'pendiente_calidad') {
                  dependencia =
                    res && res.totalInspecciones > 0
                      ? 'Inspeccionada: falta que Calidad libere el lote conforme'
                      : 'Planta finalizó: falta inspección y liberación de Calidad';
                }
                return (
                  <li key={order.id}>
                    <div className="record-copy">
                      <strong className="code">
                        {order.numeroOrden} · {order.componenteNombre}
                      </strong>
                      <p>
                        {order.empresaNombre} · Progreso Planta: {order.completadas}/{order.cantidad} uds. · {dependencia}
                      </p>
                    </div>
                    <div className="record-actions">
                      <Status tone={st.tone}>{st.label}</Status>
                      <RowLink
                        href={`/produccion/${order.numeroOrden}/recepcion`}
                        label={`Ver detalle ${order.numeroOrden}`}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {(page.pagina > 1 || page.pagina * page.limite < meta.total) && (
            <div className="panel-body actions">
              {page.pagina > 1 && <Link className="button button--secondary" href={`/produccion/recepciones?pagina=${page.pagina - 1}`}>Anterior</Link>}
              {page.pagina * page.limite < meta.total && <Link className="button button--secondary" href={`/produccion/recepciones?pagina=${page.pagina + 1}`}>Siguiente</Link>}
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
