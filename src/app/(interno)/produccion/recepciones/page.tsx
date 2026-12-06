import { Info, Layers, PackageCheck, ShieldCheck, Truck } from 'lucide-react';
import Link from 'next/link';
import { buildOperationalStageFlow } from '@/modules/flujo/workflow-config';
import {
  listarResumenRecepcionesPorOrden,
  type ResumenRecepcionListaOrden,
} from '@/modules/calidad/quality-service';
import {
  estadoOrdenOperativoLabel,
  listarOrdenes,
  type OrdenListadoItem,
} from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { parsePagination } from '@/server/http/response';
import { FlowStepper } from '@/ui/flow-stepper';
import {
  Callout,
  EmptyState,
  PageHeading,
  Panel,
  RowLink,
  Status,
  type Tone,
} from '@/ui/primitives';

export const dynamic = 'force-dynamic';

function opChipTone(estado: 'completada' | 'en_curso' | 'pausada' | 'por_iniciar'): Tone {
  switch (estado) {
    case 'completada':
      return 'good';
    case 'en_curso':
      return 'accent';
    case 'pausada':
      return 'warning';
    case 'por_iniciar':
      return 'neutral';
  }
}

function renderOrderBlock(
  order: OrdenListadoItem,
  res: ResumenRecepcionListaOrden | undefined,
  dependencia: string,
  badgeNode: React.ReactNode,
) {
  return (
    <li key={order.id} style={{ display: 'grid', gap: 10 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
          width: '100%',
          flexWrap: 'wrap',
        }}
      >
        <div className="record-copy">
          <strong className="code">
            {order.numeroOrden} · {order.componenteNombre}
          </strong>
          <p>
            {order.empresaNombre} · Progreso Planta: {order.completadas}/{order.cantidad} uds. ·{' '}
            {dependencia}
          </p>
        </div>
        <div className="record-actions">
          {badgeNode}
          <RowLink
            href={`/produccion/${order.numeroOrden}/recepcion`}
            label={`Recepcionar o consultar ${order.numeroOrden}`}
          />
        </div>
      </div>

      {res && res.lotesDetalle.length > 0 && (
        <div className="actions" style={{ gap: 6 }}>
          <span className="small muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <PackageCheck size={13} aria-hidden="true" />
            Lotes:
          </span>
          {res.lotesDetalle.map((lote) => (
            <Status
              key={lote.loteCodigo}
              tone={
                lote.resultadoEfectivo !== 'conforme'
                  ? 'danger'
                  : lote.disponibles > 0
                    ? 'good'
                    : 'neutral'
              }
            >
              {lote.loteCodigo} ·{' '}
              {lote.resultadoEfectivo !== 'conforme'
                ? 'Bloqueado'
                : `${lote.disponibles} disp. / ${lote.recibidas} rec.`}
            </Status>
          ))}
        </div>
      )}

      {res && res.operacionesResumen.length > 0 && (
        <div className="actions" style={{ gap: 6 }}>
          <span className="small muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Layers size={13} aria-hidden="true" />
            Estaciones ({res.operacionesCompletadas}/{res.totalOperaciones}):
          </span>
          {res.operacionesResumen.map((op) => (
            <Status key={op.secuencia} tone={opChipTone(op.estado)}>
              Sec. {op.secuencia} · {op.procesoNombre}
            </Status>
          ))}
        </div>
      )}
    </li>
  );
}

export default async function ReceptionIndex({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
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

  const listasParaRecepcion = items.filter(
    (order) => (resumenPorOrden[order.id]?.unidadesDisponibles ?? 0) > 0,
  );
  const completadas = items.filter((order) => {
    const res = resumenPorOrden[order.id];
    if ((res?.unidadesDisponibles ?? 0) > 0) return false;
    return (
      order.estado === 'entregada' ||
      Boolean(
        res &&
          res.lotesLiberados > 0 &&
          res.unidadesDisponibles === 0 &&
          res.unidadesRecibidas >= order.cantidad &&
          order.cantidad > 0,
      )
    );
  });
  const completadasIds = new Set(completadas.map((o) => o.id));
  const pendientesCalidad = items.filter((order) => {
    const res = resumenPorOrden[order.id];
    if ((res?.unidadesDisponibles ?? 0) > 0) return false;
    if (completadasIds.has(order.id)) return false;
    return order.estado === 'pendiente_calidad';
  });
  const enFabricacion = items.filter(
    (order) =>
      !listasParaRecepcion.some((x) => x.id === order.id) &&
      !pendientesCalidad.some((x) => x.id === order.id) &&
      !completadas.some((x) => x.id === order.id),
  );

  return (
    <div className="panel-stack">
      <PageHeading
        title="Recepción interna por lotes"
        description="Recepciona lotes liberados por Calidad agrupados por orden, revisa sus saldos disponibles y genera la Guía de Remisión PDF."
      />
      <FlowStepper
        eyebrow="Flujo operativo HANEX"
        title="Recepción y Guía de Remisión PDF"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />

      <Callout title="¿De dónde salen los lotes y saldos disponibles?" icon={Info}>
        <strong>1. Planta</strong> cierra la última operación de la orden →{' '}
        <strong>2. Calidad</strong> inspecciona el lote y libera las unidades conformes →{' '}
        <strong>3. Recepción (Logística)</strong> ingresa el saldo liberado y emite la Guía de Remisión PDF.
      </Callout>

      <Panel
        title="Órdenes listas para recepción (con saldo liberado por Calidad)"
        icon={Truck}
        tools={
          <Status tone={listasParaRecepcion.length ? 'good' : 'neutral'}>
            {listasParaRecepcion.length}
          </Status>
        }
      >
        {listasParaRecepcion.length === 0 ? (
          <EmptyState title="Ninguna orden tiene saldo liberado pendiente ahora">
            Cuando Calidad libere un lote conforme aparecerá aquí para su recepción inmediata. Abajo ves cada bloque de órdenes según su etapa actual.
          </EmptyState>
        ) : (
          <ul className="records">
            {listasParaRecepcion.map((order) => {
              const res = resumenPorOrden[order.id];
              return renderOrderBlock(
                order,
                res,
                `Liberado por: ${res?.ultimoLiberadorNombre ?? 'Calidad'} · Recibido: ${res?.unidadesRecibidas ?? 0} uds.`,
                <Status tone="good">{res?.unidadesDisponibles ?? 0} uds. disponibles</Status>,
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="Pendientes de inspección o liberación de Calidad"
        icon={ShieldCheck}
        tools={
          <Status tone={pendientesCalidad.length ? 'warning' : 'neutral'}>
            {pendientesCalidad.length}
          </Status>
        }
      >
        {pendientesCalidad.length === 0 ? (
          <div className="panel-body muted small">
            No hay órdenes esperando dictamen o liberación de Calidad en este momento.
          </div>
        ) : (
          <ul className="records">
            {pendientesCalidad.map((order) => {
              const res = resumenPorOrden[order.id];
              const st = estadoOrdenOperativoLabel(order);
              const dep =
                res && res.totalInspecciones > 0
                  ? 'Inspeccionada: falta que Calidad libere el lote conforme'
                  : 'Planta finalizó: falta inspección y liberación de Calidad';
              return renderOrderBlock(
                order,
                res,
                dep,
                <Status tone={st.tone}>{st.label}</Status>,
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="En fabricación en Planta"
        icon={Layers}
        tools={<Status>{enFabricacion.length}</Status>}
      >
        {enFabricacion.length === 0 ? (
          <div className="panel-body muted small">
            No hay órdenes activas pendientes de finalizar fabricación.
          </div>
        ) : (
          <ul className="records">
            {enFabricacion.map((order) => {
              const res = resumenPorOrden[order.id];
              const st = estadoOrdenOperativoLabel(order);
              return renderOrderBlock(
                order,
                res,
                'Esperando cierre de operaciones en Planta',
                <Status tone={st.tone}>{st.label}</Status>,
              );
            })}
          </ul>
        )}
      </Panel>

      {completadas.length > 0 && (
        <Panel
          title="Recepción completada / Entregadas"
          icon={PackageCheck}
          tools={<Status tone="good">{completadas.length}</Status>}
        >
          <ul className="records">
            {completadas.map((order) => {
              const res = resumenPorOrden[order.id];
              const st = estadoOrdenOperativoLabel(order);
              const dep =
                order.estado === 'entregada'
                  ? `Recepción y despacho completados (${res?.unidadesRecibidas ?? order.cantidad} uds.)`
                  : `Recepción completada (${res?.unidadesRecibidas ?? 0} uds.) · Lista para confirmar entrega al cliente`;
              return renderOrderBlock(
                order,
                res,
                dep,
                <Status tone={st.tone}>{st.label}</Status>,
              );
            })}
          </ul>
        </Panel>
      )}

      {(page.pagina > 1 || page.pagina * page.limite < meta.total) && (
        <div className="panel-body actions">
          {page.pagina > 1 && (
            <Link className="button button--secondary" href={`/produccion/recepciones?pagina=${page.pagina - 1}`}>
              Anterior
            </Link>
          )}
          {page.pagina * page.limite < meta.total && (
            <Link className="button button--secondary" href={`/produccion/recepciones?pagina=${page.pagina + 1}`}>
              Siguiente
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
