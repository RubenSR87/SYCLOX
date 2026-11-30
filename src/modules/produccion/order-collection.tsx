import Image from 'next/image';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { EmptyState, Progress, RowLink, Status } from '@/ui/primitives';
import { completion, type DemoOrder } from './demo';

function OrderPiece({ order }: { order: DemoOrder }) {
  return (
    <div className="table-piece">
      <Image className="thumbnail" src={'/media/stitch/' + order.photo + '.webp'} alt="" width={50} height={48} />
      <div><strong>{order.piece}</strong><span className="muted">{order.client}</span></div>
    </div>
  );
}

function OrderProgress({ order }: { order: DemoOrder }) {
  const percent = completion(order);
  return (
    <div className="order-progress">
      <span>{order.completed} / {order.quantity} · {percent}%</span>
      <Progress label={'Avance de ' + order.id} value={percent} tone={order.tone} />
    </div>
  );
}

export function OrderCollection({ items }: { items: readonly DemoOrder[] }) {
  if (!items.length) return <EmptyState title="Sin órdenes en esta vista">Cambia el filtro para consultar otras órdenes de ejemplo.</EmptyState>;
  return (
    <>
      <div className="table-wrap desktop-only">
        <table className="order-table">
          <caption className="sr-only">Órdenes de fabricación</caption>
          <thead><tr><th scope="col">Orden</th><th scope="col">Pieza y cliente</th><th scope="col">Etapa</th><th scope="col">Avance</th><th scope="col">Fecha</th><th scope="col"><span className="sr-only">Detalle</span></th></tr></thead>
          <tbody>
            {items.map((order) => (
              <tr key={order.id}>
                <td><Link className="text-link code" href={'/produccion/' + order.id}>{order.id}</Link><div className="muted code">{order.part}</div></td>
                <td><OrderPiece order={order} /></td>
                <td><Status tone={order.tone}>{order.phase}</Status>{order.delayed && <div className="small muted">Con atraso</div>}</td>
                <td><OrderProgress order={order} /></td>
                <td className="mono">{order.date}</td>
                <td><RowLink href={'/produccion/' + order.id} label={'Ver orden ' + order.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mobile-only">
        <div className="order-list">
          {items.map((order) => (
            <article className="order-card" key={order.id}>
              <div className="order-card-head">
                <strong className="code">{order.id}</strong><Status tone={order.tone}>{order.phase}</Status>
              </div>
              <OrderPiece order={order} />
              <OrderProgress order={order} />
              <Link className="button button--quiet" href={'/produccion/' + order.id}>
                <ClipboardList size={16} aria-hidden="true" />Ver orden
              </Link>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
