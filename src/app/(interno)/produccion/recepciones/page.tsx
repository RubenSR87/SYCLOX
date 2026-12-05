import Link from 'next/link';
import { buildOperationalStageFlow } from '@/modules/flujo/workflow-config';
import { listarOrdenes } from '@/modules/produccion/orders-service';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { PageHeading, Panel } from '@/ui/primitives';
import { parsePagination } from '@/server/http/response';

export default async function ReceptionIndex({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const actor = await requireInternalPageAccess('/produccion/recepciones');
  const { pagina = '1' } = await searchParams;
  const page = parsePagination(new URLSearchParams({ pagina }));
  const { items, meta } = await listarOrdenes(actor, { estado: 'pendiente_calidad' }, page, 'produccion.recepciones.leer');
  const flow = buildOperationalStageFlow({
    activeStageId: 'recepcion',
    permisos: actor.permisos,
  });

  return (
    <>
      <PageHeading
        title="Recepción interna"
        description="Recepciona lotes liberados por Calidad y genera la Guía de Remisión PDF."
      />
      <FlowStepper
        eyebrow="Flujo operativo HANEX"
        title="Recepción y Guía de Remisión PDF"
        steps={flow.steps}
        previous={flow.previous}
        next={flow.next}
        compact
      />
      <Panel title="Órdenes en control de calidad">
        {items.length === 0 ? <p>No hay órdenes en esta página.</p> : (
          <ul className="records">
            {items.map((order) => (
              <li key={order.id}>
                <Link href={`/produccion/${order.numeroOrden}/recepcion`}>{order.numeroOrden} · {order.componenteNombre}</Link>
              </li>
            ))}
          </ul>
        )}
        {page.pagina > 1 && <Link href={`/produccion/recepciones?pagina=${page.pagina - 1}`}>Anterior</Link>}
        {page.pagina * page.limite < meta.total && <Link href={`/produccion/recepciones?pagina=${page.pagina + 1}`}>Siguiente</Link>}
      </Panel>
    </>
  );
}
