import Image from 'next/image';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { EmptyState, Progress, RowLink, Status, type Tone } from '@/ui/primitives';
import { completion, type DemoOrder } from './demo';
import type { OrdenListadoItem } from './orders-service';

export interface OrderCollectionEntry {
  id: string;
  numeroOrden: string;
  part: string;
  piece: string;
  client: string;
  photo: string;
  quantity: number;
  completed: number;
  phase: string;
  tone: Tone;
  date: string;
  priority: 'alta' | 'normal';
  delayed?: boolean;
  href: string;
}

function formatDate(isoOrFormatted: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrFormatted)) {
    const [y, m, d] = isoOrFormatted.split('-');
    return `${d}/${m}/${y}`;
  }
  return isoOrFormatted;
}

function mapEstadoToUi(estado: OrdenListadoItem['estado']): { phase: string; tone: Tone } {
  switch (estado) {
    case 'pendiente':
      return { phase: 'Pendiente', tone: 'neutral' };
    case 'programada':
      return { phase: 'Programada', tone: 'accent' };
    case 'en_produccion':
      return { phase: 'En producción', tone: 'accent' };
    case 'pendiente_calidad':
      return { phase: 'Pendiente calidad', tone: 'warning' };
    case 'entregada':
      return { phase: 'Entregada', tone: 'good' };
  }
}

export function fromOrdenListadoItem(item: OrdenListadoItem): OrderCollectionEntry {
  const ui = mapEstadoToUi(item.estado);
  return {
    id: item.id,
    numeroOrden: item.numeroOrden,
    part: item.numeroParte,
    piece: item.componenteNombre,
    client: item.empresaNombre,
    photo: item.foto,
    quantity: item.cantidad,
    completed: item.completadas,
    phase: ui.phase,
    tone: ui.tone,
    date: formatDate(item.fechaRequerida),
    priority: item.prioridad,
    href: '/produccion/' + item.numeroOrden,
  };
}

function fromDemoOrder(order: DemoOrder): OrderCollectionEntry {
  return {
    id: order.id,
    numeroOrden: order.id,
    part: order.part,
    piece: order.piece,
    client: order.client,
    photo: order.photo,
    quantity: order.quantity,
    completed: order.completed,
    phase: order.phase,
    tone: order.tone,
    date: order.date,
    priority: order.priority === 'Alta' ? 'alta' : 'normal',
    delayed: order.delayed,
    href: '/produccion/' + order.id,
  };
}

function isDemoOrder(item: DemoOrder | OrderCollectionEntry): item is DemoOrder {
  return 'acceptedOrder' in item;
}

function OrderPiece({ order }: { order: OrderCollectionEntry }) {
  return (
    <div className="table-piece">
      <Image
        className="thumbnail"
        src={'/media/stitch/' + order.photo + '.webp'}
        alt=""
        width={50}
        height={48}
      />
      <div>
        <strong>{order.piece}</strong>
        <span className="muted">{order.client}</span>
      </div>
    </div>
  );
}

function OrderProgress({ order }: { order: OrderCollectionEntry }) {
  const percent = order.quantity > 0 ? Math.round((order.completed / order.quantity) * 100) : 0;
  return (
    <div className="order-progress">
      <span>
        {order.completed} / {order.quantity} · {percent}%
      </span>
      <Progress label={'Avance de ' + order.numeroOrden} value={percent} tone={order.tone} />
    </div>
  );
}

export function OrderCollection({ items }: { items: readonly (DemoOrder | OrderCollectionEntry)[] }) {
  const entries = items.map((item) => (isDemoOrder(item) ? fromDemoOrder(item) : item));
  if (!entries.length) {
    return (
      <EmptyState title="Sin órdenes en esta vista">
        Cambia los filtros para consultar otras órdenes autorizadas.
      </EmptyState>
    );
  }
  return (
    <>
      <div className="table-wrap desktop-only">
        <table className="order-table">
          <caption className="sr-only">Órdenes de fabricación</caption>
          <thead>
            <tr>
              <th scope="col">Orden</th>
              <th scope="col">Pieza y cliente</th>
              <th scope="col">Etapa</th>
              <th scope="col">Avance</th>
              <th scope="col">Fecha</th>
              <th scope="col">
                <span className="sr-only">Detalle</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((order) => (
              <tr key={order.id}>
                <td>
                  <Link className="text-link code" href={order.href}>
                    {order.numeroOrden}
                  </Link>
                  <div className="muted code">{order.part}</div>
                </td>
                <td>
                  <OrderPiece order={order} />
                </td>
                <td>
                  <Status tone={order.tone}>{order.phase}</Status>
                  {order.priority === 'alta' && <div className="small muted">Prioridad alta</div>}
                </td>
                <td>
                  <OrderProgress order={order} />
                </td>
                <td className="mono">{order.date}</td>
                <td>
                  <RowLink href={order.href} label={'Ver orden ' + order.numeroOrden} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mobile-only">
        <div className="order-list">
          {entries.map((order) => (
            <article className="order-card" key={order.id}>
              <div className="order-card-head">
                <strong className="code">{order.numeroOrden}</strong>
                <Status tone={order.tone}>{order.phase}</Status>
              </div>
              <OrderPiece order={order} />
              <OrderProgress order={order} />
              <Link className="button button--quiet" href={order.href}>
                <ClipboardList size={16} aria-hidden="true" />
                Ver orden
              </Link>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}

export { completion };
