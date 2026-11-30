import Link from 'next/link';
import { ArrowLeft, ClipboardList, FileText, Plus, Truck, Wrench } from 'lucide-react';
import { ButtonLink, DataCells, EmptyState, PageHeading, Panel, RowLink, Status } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';
import { portalCompany, portalRecords, type PortalSection } from './demo';

const sectionNames = {
  solicitudes: 'Mis solicitudes',
  cotizaciones: 'Cotizaciones publicadas',
  pedidos: 'Mis pedidos',
};

export function PortalHome() {
  return (
    <>
      <PageHeading title="Portal cliente" description={portalCompany + ' · Empresa de ejemplo'}>
        <ButtonLink href="/portal/solicitudes/nueva" icon={Plus} variant="primary">Nueva solicitud</ButtonLink>
      </PageHeading>
      <div className="stack">
        <div className="report-grid">
          <Link href="/portal/solicitudes" className="module-card"><ClipboardList size={23} /><h2>Mis solicitudes</h2><p>Revisa el estado de tus requerimientos.</p></Link>
          <Link href="/portal/cotizaciones" className="module-card"><FileText size={23} /><h2>Cotizaciones</h2><p>Consulta las propuestas publicadas para tu empresa.</p></Link>
          <Link href="/portal/pedidos" className="module-card"><Truck size={23} /><h2>Mis pedidos</h2><p>Consulta el estado y las fechas confirmadas.</p></Link>
          <Link href="/portal/reportes" className="module-card"><Wrench size={23} /><h2>Reportes y encuestas</h2><p>Comparte el desempeño en campo de tus componentes.</p></Link>
        </div>
      </div>
    </>
  );
}

export function PortalList({ section }: { section: PortalSection }) {
  const records = portalRecords[section];
  return (
    <>
      <PageHeading title={sectionNames[section]} description={portalCompany + ' · Empresa de ejemplo'}>
        {section === 'solicitudes' && <ButtonLink href="/portal/solicitudes/nueva" icon={Plus} variant="primary">Nueva solicitud</ButtonLink>}
      </PageHeading>
      <Panel title="Registros" icon={ClipboardList}>
        {records.length ? <ul className="records">
          {records.map((record) => (
            <li key={record.id}>
              <div className="record-copy"><strong className="code">{record.id}</strong><p>{record.title}</p></div>
              <div className="record-actions"><Status tone={section === 'cotizaciones' ? 'good' : 'neutral'}>{record.status}</Status><RowLink href={'/portal/' + section + '/' + record.id} label={'Ver ' + record.id} /></div>
            </li>
          ))}
        </ul> : <EmptyState title="Sin registros disponibles">Aún no hay registros en esta sección.</EmptyState>}
      </Panel>
    </>
  );
}

export function PortalDetail({ section, id }: { section: PortalSection; id: string }) {
  const record = portalRecords[section].find((item) => item.id === id);
  if (!record) return null;
  return (
    <>
      <PageHeading title={record.title} eyebrow={record.id} description={record.details}>
        <ButtonLink href={'/portal/' + section} icon={ArrowLeft}>{sectionNames[section]}</ButtonLink>
      </PageHeading>
      <Panel title="Resumen para el cliente" icon={ClipboardList} tools={<Status tone={section === 'cotizaciones' ? 'good' : 'neutral'}>{record.status}</Status>}>
        <div className="panel-body"><DataCells items={record.facts} /></div>
      </Panel>
    </>
  );
}

export function PortalRequestForm() {
  return (
    <>
      <PageHeading title="Solicitar cotización" description="Describe qué necesitas fabricar y adjunta la especificación si está disponible.">
        <ButtonLink href="/portal/solicitudes" icon={ArrowLeft}>Mis solicitudes</ButtonLink>
      </PageHeading>
      <Panel title="Información del requerimiento" icon={FileText}>
        <div className="panel-body">
          <PreviewForm action="Simular envío" fields={[
            { name: 'sol-componente', label: 'Pieza o componente', required: true },
            { name: 'sol-cantidad', label: 'Cantidad', kind: 'number', min: 1, required: true },
            { name: 'sol-contacto', label: 'Correo de contacto', kind: 'email', required: true },
            { name: 'sol-adjunto', label: 'Plano o especificación', kind: 'file', accept: '.pdf,.png,.jpg,.jpeg' },
            { name: 'sol-detalle', label: 'Descripción y requisitos', kind: 'textarea', required: true },
          ]} />
        </div>
      </Panel>
    </>
  );
}
