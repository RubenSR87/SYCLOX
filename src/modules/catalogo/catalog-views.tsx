import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Boxes, CalendarClock, Check, ClipboardList, FileText, Plus, Ruler, Search, Wrench } from 'lucide-react';
import { ButtonLink, Callout, DataCells, EmptyState, PageHeading, Panel, RowLink, Status } from '@/ui/primitives';
import { parts, type DemoPart } from './demo';

function normalize(value: string) {
  return value.toLocaleLowerCase('es-PE').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function CatalogView({ query, material, process }: { query: string; material: string; process: string }) {
  const materials = [...new Set(parts.map((part) => part.material))];
  const processes = [...new Set(parts.map((part) => part.process))];
  const matching = parts.filter((part) => normalize(part.id + ' ' + part.name).includes(normalize(query.trim()))
    && (!material || material === part.material) && (!process || process === part.process));
  return (
    <>
      <PageHeading title="Catálogo técnico" description="Busca componentes por parte, descripción, material o proceso.">
        <ButtonLink href="/catalogo/nuevo" icon={Plus} variant="primary">Nuevo componente</ButtonLink>
      </PageHeading>
      <div className="stack">
        <Panel title="Filtros" icon={Search}>
          <div className="panel-body">
            <form className="filter-form" action="/catalogo">
              <div className="field filter-search"><label htmlFor="catalog-q">Parte o descripción</label><input id="catalog-q" name="q" defaultValue={query} placeholder="Ej. NP-2048 o buje" /></div>
              <div className="field"><label htmlFor="catalog-material">Material</label><select id="catalog-material" name="material" defaultValue={material}><option value="">Todos</option>{materials.map((item) => <option key={item}>{item}</option>)}</select></div>
              <div className="field"><label htmlFor="catalog-proceso">Proceso</label><select id="catalog-proceso" name="proceso" defaultValue={process}><option value="">Todos</option>{processes.map((item) => <option key={item}>{item}</option>)}</select></div>
              <button className="button button--dark" type="submit"><Search size={17} aria-hidden="true" />Buscar</button>
            </form>
          </div>
        </Panel>
        <Panel title="Componentes técnicos" icon={Boxes} tools={<Status>{matching.length} resultados</Status>}>
          {matching.length ? (
            <ul className="records">
              {matching.map((part) => (
                <li key={part.id}>
                  <div className="table-piece">
                    <Image className="thumbnail" src={'/media/stitch/' + part.photo + '.webp'} alt="" width={50} height={48} />
                    <div className="record-copy">
                      <Link className="text-link" href={'/catalogo/' + part.id}>{part.name}</Link>
                      <p><span className="code">{part.id}</span> · {part.material} · {part.process}</p>
                    </div>
                  </div>
                  <RowLink href={'/catalogo/' + part.id} label={'Abrir ficha ' + part.id} />
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No se encontraron componentes"><Link className="text-link" href="/catalogo">Limpiar filtros</Link></EmptyState>}
        </Panel>
      </div>
    </>
  );
}

const events = [
  { title: 'Solicitud y cotización', date: '2026-07-02', label: '02/07/2026', content: 'Se registró la revisión comercial de la cotización de referencia.', note: 'Comercial' },
  { title: 'Orden de fabricación', date: '2026-07-08', label: '08/07/2026', content: 'Planeamiento vinculó una orden a la versión aceptada del pedido.', note: 'Planeamiento' },
  { title: 'Mecanizado', date: '2026-07-14', label: '14/07/2026', content: 'Torneado interior y control de cotas según el plano vigente.', note: 'Taller central' },
  { title: 'Control metrológico', date: '2026-07-18', label: '18/07/2026', content: 'Inspección dimensional conforme para el lote evaluado.', note: 'Calidad' },
  { title: 'Despacho y entrega', date: '2026-07-22', label: '22/07/2026', content: 'Se registró la entrega del lote al cliente de ejemplo.', note: 'Despacho' },
  { title: 'Reporte en campo', date: '2026-09-15', label: '15/09/2026', content: 'El cliente reportó desgaste. El origen y las horas de uso constan en posventa.', note: 'Pendiente de validación', pending: true },
];

function TechnicalHistory({ available }: { available: boolean }) {
  return (
    <Panel title="Trazabilidad del componente" icon={CalendarClock}>
      {available ? (
        <div className="panel-body">
          <ol className="timeline">
            {events.map((event) => (
              <li key={event.title}>
                <span className={'timeline-icon' + (event.pending ? ' timeline-icon--pending' : '')}>
                  {event.pending ? <Wrench size={15} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
                </span>
                <div className="timeline-head"><strong>{event.title}</strong><time dateTime={event.date}>{event.label}</time></div>
                <p>{event.content}</p>
                {event.pending ? <small><Status tone="warning">{event.note}</Status></small> : <small className="muted mono">{event.note}</small>}
              </li>
            ))}
          </ol>
        </div>
      ) : <EmptyState title="Historial sin registros">El catálogo de ejemplo solo contiene información técnica para este componente.</EmptyState>}
    </Panel>
  );
}

function TechnicalDocuments({ part }: { part: DemoPart }) {
  return (
    <Panel title="Expediente técnico y calidad" icon={FileText}>
      <ul className="records">
        <li>
          <div className="record-copy"><strong className="code">PL-{part.id}</strong><p>Plano · {part.revision}</p></div>
          {part.id === 'NP-2048' ? (
            <ButtonLink href="/media/stitch/plano-ilustrativo.webp" target="_blank" rel="noreferrer">Ver muestra</ButtonLink>
          ) : <Status>Pendiente de adjuntar</Status>}
        </li>
        <li><div className="record-copy"><strong>Certificado de calidad</strong><p>Evidencia del lote</p></div><Status tone="warning">Pendiente</Status></li>
      </ul>
    </Panel>
  );
}

export function PartView({ part, tab }: { part: DemoPart; tab?: string }) {
  const special = part.id === 'NP-2048';
  const selected = tab === 'documentos' || tab === 'historial' ? tab : 'informacion';
  const url = '/catalogo/' + part.id;
  const tabs = [{ id: 'informacion', label: 'Información' }, { id: 'documentos', label: 'Planos y documentos' }, { id: 'historial', label: 'Historial' }];
  return (
    <>
      <div className="actions before-heading">
        <ButtonLink href="/catalogo" variant="quiet" icon={ArrowLeft}>Catálogo</ButtonLink>
        <Status tone="good">Vigente</Status>
      </div>
      <PageHeading title={part.name} eyebrow={part.id} description={part.description}>
        <ButtonLink href={url + '/editar'} icon={Ruler}>Editar ficha</ButtonLink>
        <ButtonLink href={'/comercial/cotizaciones/nueva?parte=' + part.id} icon={ClipboardList} variant="primary">Preparar cotización</ButtonLink>
      </PageHeading>
      <div className="stack">
        <nav className="tabs" aria-label="Secciones de la ficha">
          {tabs.map(({ id, label }) => (
            <Link key={id} className="tab" aria-current={id === selected ? 'page' : undefined}
              href={id === 'informacion' ? url : url + '?vista=' + id} scroll={false}>{label}</Link>
          ))}
        </nav>
        {selected === 'documentos' && <TechnicalDocuments part={part} />}
        {selected === 'historial' && <TechnicalHistory available={special} />}
        {selected === 'informacion' && (
          <div className="columns columns--balanced">
            <div className="stack">
              <Panel title="Especificaciones metrológicas" icon={Ruler}>
                <div className="panel-body">
                  <DataCells items={special ? [
                    { label: 'Material base', value: 'SAE 660', note: 'Bronce' },
                    { label: 'Tolerancia', value: '±0.012 mm', note: 'Mecanizado' },
                    { label: 'Acabado', value: 'Ra 0.8 µm' },
                    { label: 'Ø exterior', value: '185 mm' },
                    { label: 'Ø interior', value: '120 mm' },
                    { label: 'Longitud', value: '210 mm' },
                  ] : [
                    { label: 'Material', value: part.material },
                    { label: 'Proceso', value: part.process },
                    { label: 'Revisión', value: part.revision },
                  ]} />
                </div>
              </Panel>
              <Panel title="Pieza y plano" icon={FileText}>
                <div className={'panel-body' + (special ? ' media-grid' : '')}>
                  <figure className="media">
                    <Image src={'/media/stitch/' + part.photo + '.webp'} width={512} height={286} alt={part.name + ', imagen ilustrativa'} sizes="(max-width: 600px) 100vw, 42vw" />
                    <figcaption>Referencia visual del componente</figcaption>
                  </figure>
                  {special && (
                    <figure className="media">
                      <Image src="/media/stitch/plano-ilustrativo.webp" width={512} height={286} alt="Vista ilustrativa del plano con las cotas 185, 120 y 210 mm" sizes="(max-width: 600px) 100vw, 42vw" />
                      <figcaption>Plano ilustrativo · {part.revision}</figcaption>
                    </figure>
                  )}
                </div>
              </Panel>
              {special && <Callout title="Recomendación técnica registrada" tone="accent" icon={Wrench}>Consultar con Ingeniería la especificación de lubricación antes del siguiente lote.</Callout>}
              <TechnicalDocuments part={part} />
            </div>
            <TechnicalHistory available={special} />
          </div>
        )}
      </div>
    </>
  );
}
