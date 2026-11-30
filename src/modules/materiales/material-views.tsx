import { ArrowLeft, Package, Plus } from 'lucide-react';
import { orders, type DemoOrder } from '@/modules/produccion/demo';
import { ButtonLink, DataCells, EmptyState, PageHeading, Panel, RowLink } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';

export function MaterialsList() {
  return (
    <>
      <PageHeading title="Consumos de materiales" description="Consulta cantidades previstas y utilizadas por orden de fabricación." />
      <Panel title="Seleccionar orden" icon={Package}>
        <ul className="records">
          {orders.map((order) => (
            <li key={order.id}>
              <div className="record-copy"><strong className="code">{order.id}</strong><p>{order.piece}</p></div>
              <RowLink href={'/materiales/' + order.id} label={'Ver consumos de ' + order.id} />
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

export function MaterialDetail({ order }: { order: DemoOrder }) {
  return (
    <>
      <PageHeading title="Consumos por orden" eyebrow={order.id} description={order.piece}>
        <ButtonLink href="/materiales" icon={ArrowLeft}>Materiales</ButtonLink>
      </PageHeading>
      <div className="columns">
        <Panel title="Consumo registrado" icon={Package}>
          {order.id === 'OP-1054' ? <div className="panel-body">
            <DataCells items={[{ label: 'Material', value: 'Bronce SAE 660' }, { label: 'Previsto', value: '78 kg' }, { label: 'Consumido', value: '51.5 kg' }]} />
          </div> : <EmptyState title="Sin consumos registrados">Todavía no hay movimientos de ejemplo para esta orden.</EmptyState>}
        </Panel>
        <Panel title="Nuevo registro o corrección" icon={Plus}>
          <div className="panel-body">
            <PreviewForm action="Simular consumo" fields={[
              { name: 'consumo-material', label: 'Material', required: true },
              { name: 'consumo-unidad', label: 'Unidad', kind: 'select', options: ['kg', 'm', 'unidad'], required: true },
              { name: 'consumo-cantidad', label: 'Cantidad', kind: 'number', min: 0.01, step: 0.01, required: true },
              { name: 'consumo-fecha', label: 'Fecha de consumo', kind: 'date', required: true },
              { name: 'consumo-motivo', label: 'Motivo si es una corrección', kind: 'textarea' },
            ]} />
          </div>
        </Panel>
      </div>
    </>
  );
}
