import { ArrowLeft, Plus, ShieldCheck } from 'lucide-react';
import {
  ButtonLink,
  EmptyState,
  PageHeading,
  Panel,
  RowLink,
  Status,
} from '@/ui/primitives';
import type { OrdenListadoItem } from '@/modules/produccion/orders-service';
import {
  createSyntheticQualityAndReceptionPorts,
  type EventoTrazabilidad,
  type InspeccionVista,
} from './quality-port';
import { NewInspectionFormClient, QualityDetailClient } from './quality-client';

export function QualityList({ ordenes }: { ordenes: OrdenListadoItem[] }) {
  return (
    <>
      <PageHeading
        title="Control de calidad"
        description="Consulta inspecciones por lote, regularizaciones, liberaciones y trazabilidad."
      >
        <ButtonLink href="/calidad/inspecciones/nueva" icon={Plus} variant="primary">
          Registrar inspección
        </ButtonLink>
      </PageHeading>
      <Panel
        title="Órdenes en seguimiento de calidad"
        icon={ShieldCheck}
        tools={<Status>{ordenes.length} órdenes</Status>}
      >
        {ordenes.length ? (
          <ul className="records">
            {ordenes.map((order) => (
              <li key={order.id}>
                <div className="record-copy">
                  <strong className="code">
                    {order.numeroOrden} · {order.numeroParte}
                  </strong>
                  <p>
                    {order.componenteNombre} · {order.empresaNombre} ({order.completadas}/
                    {order.cantidad} uds.)
                  </p>
                </div>
                <div className="record-actions">
                  <Status tone={order.estado === 'pendiente_calidad' ? 'warning' : 'neutral'}>
                    {order.estado}
                  </Status>
                  <RowLink
                    href={'/calidad/' + order.numeroOrden}
                    label={'Ver calidad de ' + order.numeroOrden}
                  />
                </div>
              </li>
            ))}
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

export async function QualityDetail({ order }: { order: OrdenListadoItem }) {
  const ports = createSyntheticQualityAndReceptionPorts({
    ordenId: order.id,
    numeroOrden: order.numeroOrden,
    componenteId: order.componenteId,
    numeroParte: order.numeroParte,
  });
  const [inspRes, trazRes] = await Promise.all([
    ports.qualityPort.listarInspecciones({ ordenId: order.id }),
    ports.qualityPort.consultarTrazabilidad({ ordenId: order.id }),
  ]);

  const inspecciones: InspeccionVista[] = inspRes.ok ? inspRes.data : [];
  const eventos: EventoTrazabilidad[] = trazRes.ok ? trazRes.data : [];

  return (
    <>
      <PageHeading
        title="Trazabilidad y calidad por lote"
        eyebrow={order.numeroOrden}
        description={`${order.componenteNombre} · ${order.empresaNombre}`}
      >
        <ButtonLink href={'/produccion/' + order.numeroOrden} icon={ArrowLeft}>
          Volver a la orden
        </ButtonLink>
        <ButtonLink href={'/produccion/' + order.numeroOrden + '/recepcion'} variant="primary">
          Recepción interna
        </ButtonLink>
      </PageHeading>
      <QualityDetailClient
        ordenId={order.id}
        numeroOrden={order.numeroOrden}
        componenteId={order.componenteId}
        numeroParte={order.numeroParte}
        initialInspecciones={inspecciones}
        initialEventos={eventos}
      />
    </>
  );
}

export function NewInspection({
  ordenes,
}: {
  ordenes: { id: string; numeroOrden: string; componenteId: string; numeroParte: string }[];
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
          <NewInspectionFormClient ordenes={ordenes} />
        </div>
      </Panel>
    </>
  );
}
