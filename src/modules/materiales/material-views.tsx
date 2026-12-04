import { ArrowLeft, Package } from 'lucide-react';
import type { OrdenListadoItem } from '@/modules/produccion/orders-service';
import {
  ButtonLink,
  EmptyState,
  PageHeading,
  Panel,
  RowLink,
  Status,
} from '@/ui/primitives';
import { createSyntheticMaterialsPort } from './materials-port';
import { MaterialsClient } from './materials-client';

export function MaterialsList({ ordenes }: { ordenes: OrdenListadoItem[] }) {
  return (
    <>
      <PageHeading
        title="Consumos de materiales"
        description="Consulta consumos por material y unidad, ajustes auditados y totales por orden."
      />
      <Panel
        title="Seleccionar orden"
        icon={Package}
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
                    {order.componenteNombre} · {order.empresaNombre}
                  </p>
                </div>
                <RowLink
                  href={'/materiales/' + order.numeroOrden}
                  label={'Ver consumos de ' + order.numeroOrden}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Sin órdenes disponibles">
            No existen órdenes visibles en tu ámbito.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}

export async function MaterialDetail({
  order,
  materiales,
}: {
  order: OrdenListadoItem;
  materiales: { id: string; nombre: string }[];
}) {
  const ordenCerrada = order.estado === 'entregada';
  const port = createSyntheticMaterialsPort({ ordenCerrada });
  const res = await port.listarConsumos(order.id);
  const data = res.ok
    ? res.data
    : { consumos: [], totales: [], ordenCerrada };

  return (
    <>
      <PageHeading
        title="Consumos por orden"
        eyebrow={order.numeroOrden}
        description={`${order.componenteNombre} · ${order.empresaNombre}`}
      >
        <ButtonLink href="/materiales" icon={ArrowLeft}>
          Materiales
        </ButtonLink>
        <ButtonLink href={'/produccion/' + order.numeroOrden}>Ver orden</ButtonLink>
      </PageHeading>
      <MaterialsClient
        ordenId={order.id}
        ordenCerrada={data.ordenCerrada}
        materiales={materiales}
        initialConsumos={data.consumos}
        initialTotales={data.totales}
      />
    </>
  );
}
