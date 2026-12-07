import type { Actor } from '@/server/auth/actor';
import type { PermisoCodigo } from '@/server/db/types';
import { buildOperationalStageFlow, buildOrderFlowSteps } from '@/modules/flujo/workflow-config';
import { hasPermission } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { listarInspecciones, type ResumenCalidadOrden } from './quality-service';
import { trazabilidad } from './trazabilidad-service';
import { ArrowLeft, Plus, ShieldCheck } from 'lucide-react';
import {
  ButtonLink,
  EmptyState,
  PageHeading,
  Panel,
  RowLink,
  Status,
  type Tone,
} from '@/ui/primitives';
import type { OrdenListadoItem } from '@/modules/produccion/orders-service';
import { NewInspectionFormClient, QualityDetailClient } from './quality-client';

function qualityOrderBadge(
  order: OrdenListadoItem,
  resumen?: ResumenCalidadOrden,
): { label: string; tone: Tone } {
  if (order.estado === 'entregada') {
    return { label: 'Entregada', tone: 'good' };
  }
  if (resumen && resumen.liberadas >= order.cantidad && order.cantidad > 0) {
    return { label: 'Calidad liberada · Lista para Recepción', tone: 'good' };
  }
  if (resumen && resumen.liberadas > 0) {
    return {
      label: `Liberación parcial (${resumen.liberadas}/${order.cantidad} uds.)`,
      tone: 'accent',
    };
  }
  if (resumen && resumen.pendientesLiberar > 0) {
    return {
      label: `Conforme · Falta liberar (${resumen.pendientesLiberar} uds.)`,
      tone: 'warning',
    };
  }
  if (resumen && resumen.bloqueadas > 0) {
    return { label: 'Con lote observado / bloqueado', tone: 'danger' };
  }
  switch (order.estado) {
    case 'pendiente_calidad':
      return { label: 'Pendiente de inspección', tone: 'warning' };
    case 'en_produccion':
      return { label: 'En producción', tone: 'accent' };
    case 'programada':
      return { label: 'Programada', tone: 'neutral' };
    case 'pendiente':
      return { label: 'Pendiente', tone: 'neutral' };
  }
}

export function QualityList({
  ordenes,
  resumenPorOrden = {},
  canCreate = true,
  permisos = [],
}: {
  ordenes: OrdenListadoItem[];
  resumenPorOrden?: Record<string, ResumenCalidadOrden>;
  canCreate?: boolean;
  permisos?: readonly PermisoCodigo[];
}) {
  const flow = permisos.length
    ? buildOperationalStageFlow({ activeStageId: 'calidad', permisos })
    : { steps: [], previous: null, next: null };

  return (
    <>
      <PageHeading
        title="Control de calidad"
        description="Consulta inspecciones por lote, regularizaciones, liberaciones y trazabilidad."
      >
        {canCreate && (
          <ButtonLink href="/calidad/inspecciones/nueva" icon={Plus} variant="primary">
            Registrar inspección
          </ButtonLink>
        )}
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo operativo HANEX"
          title="Calidad en la secuencia"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}
      <Panel
        title="Órdenes en seguimiento de calidad"
        icon={ShieldCheck}
        tools={<Status>{ordenes.length} órdenes</Status>}
      >
        {ordenes.length ? (
          <ul className="records">
            {ordenes.map((order) => {
              const resumen = resumenPorOrden[order.id];
              const badge = qualityOrderBadge(order, resumen);
              return (
                <li key={order.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {order.numeroOrden} · {order.numeroParte}
                    </strong>
                    <p>
                      {order.componenteNombre} · {order.empresaNombre} ({order.completadas}/
                      {order.cantidad} uds.)
                      {resumen && (resumen.liberadas > 0 || resumen.pendientesLiberar > 0)
                        ? ` · Liberadas: ${resumen.liberadas}/${order.cantidad} uds.`
                        : ''}
                    </p>
                  </div>
                  <div className="record-actions">
                    <Status tone={badge.tone}>{badge.label}</Status>
                    <RowLink
                      href={'/calidad/' + order.numeroOrden}
                      label={'Ver calidad de ' + order.numeroOrden}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="Sin órdenes disponibles">
            No existen órdenes visibles en tu ámbito para inspeccionar.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}

export async function QualityDetail({ order, actor }: { order: OrdenListadoItem; actor: Actor }) {
  const query = new URLSearchParams({ ordenId: order.id });
  const [inspResult, eventos] = await Promise.all([
    listarInspecciones(actor, query, { pagina: 1, limite: 20 }),
    hasPermission(actor, 'trazabilidad.leer')
      ? trazabilidad(actor, query, { pagina: 1, limite: 100 }).then((result) => result.items)
      : [],
  ]);
  const inspecciones = inspResult.items;
  const totalLiberadas = inspecciones.reduce(
    (acc, i) => acc + (i.resultadoEfectivo === 'conforme' ? i.liberadoTotal : 0),
    0,
  );
  const calidadLiberada = totalLiberadas >= order.cantidad && order.cantidad > 0;
  const orderFlow = buildOrderFlowSteps({
    numeroOrden: order.numeroOrden,
    estadoOrden: order.estado,
    activeStepId: 'calidad',
    permisos: actor.permisos,
    calidadLiberada,
    recepcionCompletada: (order.recibidas ?? 0) >= order.cantidad && order.cantidad > 0,
  });

  return (
    <>
      <PageHeading
        title="Trazabilidad y calidad por lote"
        eyebrow={order.numeroOrden}
        description={`${order.componenteNombre} · ${order.empresaNombre}`}
      >
        <ButtonLink href="/calidad" icon={ArrowLeft}>Calidad</ButtonLink>
        {hasPermission(actor, 'produccion.recepciones.leer') && (
          <ButtonLink href={'/produccion/' + order.numeroOrden + '/recepcion'} variant="primary">
            Recepción interna
          </ButtonLink>
        )}
        {hasPermission(actor, 'calidad.inspecciones.crear') && (
          <ButtonLink
            href={'/calidad/inspecciones/nueva?orden=' + encodeURIComponent(order.numeroOrden)}
            icon={Plus}
          >
            Registrar inspección
          </ButtonLink>
        )}
      </PageHeading>
      <FlowStepper
        eyebrow={`Flujo de orden · ${order.numeroOrden}`}
        title="Secuencia operativa"
        steps={orderFlow.steps}
        previous={orderFlow.previous}
        next={orderFlow.next}
      />
      <QualityDetailClient
        key={`${order.id}-${inspecciones.length}-${eventos.length}`}
        ordenId={order.id}
        numeroOrden={order.numeroOrden}
        componenteId={order.componenteId}
        numeroParte={order.numeroParte}
        initialInspecciones={inspecciones}
        initialTotalInspecciones={inspResult.meta.total}
        initialEventos={eventos}
        canTrace={hasPermission(actor, 'trazabilidad.leer')}
        canRelease={hasPermission(actor, 'calidad.liberar')}
        canRegularize={hasPermission(actor, 'calidad.regularizar')}
        canReadCertificate={hasPermission(actor, 'calidad.certificados.leer')}
        canUploadCertificate={hasPermission(actor, 'calidad.certificados.editar')}
        ordenCantidad={order.cantidad}
        estadoOrden={order.estado}
        canReadReceptions={hasPermission(actor, 'produccion.recepciones.leer')}
      />
    </>
  );
}

export function NewInspection({
  ordenes,
  initialOrden,
}: {
  ordenes: {
    id: string;
    numeroOrden: string;
    componenteId: string;
    numeroParte: string;
    estado?: string;
    estadoOperativo?: string;
    liberadas?: number;
    cantidad?: number;
    completadas?: number;
  }[];
  initialOrden?: string;
}) {
  return (
    <>
      <PageHeading
        title="Registrar inspección"
        description="Asocia el control de lote y mediciones dimensionales a la orden o componente."
      >
        <ButtonLink href="/calidad" icon={ArrowLeft}>
          Control de calidad
        </ButtonLink>
      </PageHeading>
      <Panel title="Resultado y mediciones del lote" icon={ShieldCheck}>
        <div className="panel-body">
          <NewInspectionFormClient ordenes={ordenes} initialOrden={initialOrden} />
        </div>
      </Panel>
    </>
  );
}
