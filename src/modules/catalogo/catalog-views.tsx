import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  Boxes,
  CalendarClock,
  Check,
  ClipboardList,
  Download,
  FileText,
  Lock,
  Plus,
  Ruler,
  Search,
} from 'lucide-react';
import type {
  AntecedenteComponente,
  ComponenteDetalle,
  ComponenteResumen,
} from './catalog-service';
import type { PaginationMeta } from '@/server/http/response';
import {
  ButtonLink,
  Callout,
  DataCells,
  EmptyState,
  PageHeading,
  Panel,
  RowLink,
  Status,
} from '@/ui/primitives';

export function CatalogView({
  query,
  materialId,
  procesoId,
  items,
  meta,
  materiales,
  procesos,
  canCreate,
}: {
  query: string;
  materialId: string;
  procesoId: string;
  items: ComponenteResumen[];
  meta: PaginationMeta;
  materiales: { id: string; nombre: string; codigo: string }[];
  procesos: { id: string; nombre: string }[];
  canCreate: boolean;
}) {
  const totalPages = Math.max(1, Math.ceil(meta.total / meta.limite));

  function buildPageHref(nextPage: number) {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (materialId) params.set('materialId', materialId);
    if (procesoId) params.set('procesoId', procesoId);
    if (nextPage > 1) params.set('pagina', String(nextPage));
    const qs = params.toString();
    return qs ? `/catalogo?${qs}` : '/catalogo';
  }

  return (
    <>
      <PageHeading
        title="Catálogo técnico"
        description="Busca componentes por parte, descripción, material o proceso."
      >
        {canCreate && <ButtonLink href="/catalogo/nuevo" icon={Plus} variant="primary">
          Nuevo componente
        </ButtonLink>}
      </PageHeading>
      <div className="stack">
        <Panel title="Filtros" icon={Search}>
          <div className="panel-body">
            <form className="filter-form" action="/catalogo">
              <div className="field filter-search">
                <label htmlFor="catalog-q">Parte o descripción</label>
                <input
                  id="catalog-q"
                  name="q"
                  defaultValue={query}
                  placeholder="Ej. NP-DEMO-01 o buje"
                />
              </div>
              <div className="field">
                <label htmlFor="catalog-material">Material</label>
                <select id="catalog-material" name="materialId" defaultValue={materialId}>
                  <option value="">Todos</option>
                  {materiales.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="catalog-proceso">Proceso</label>
                <select id="catalog-proceso" name="procesoId" defaultValue={procesoId}>
                  <option value="">Todos</option>
                  {procesos.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <button className="button button--dark" type="submit">
                <Search size={17} aria-hidden="true" />
                Buscar
              </button>
            </form>
          </div>
        </Panel>
        <Panel
          title="Componentes técnicos"
          icon={Boxes}
          tools={<Status>{meta.total} resultados</Status>}
        >
          {items.length ? (
            <>
              <ul className="records">
                {items.map((part) => (
                  <li key={part.id}>
                    <div className="table-piece">
                      <Image
                        className="thumbnail"
                        src={'/media/stitch/' + part.foto + '.webp'}
                        alt=""
                        width={50}
                        height={48}
                      />
                      <div className="record-copy">
                        <Link className="text-link" href={'/catalogo/' + part.numeroParte}>
                          {part.nombre}
                        </Link>
                        <p>
                          <span className="code">{part.numeroParte}</span> · {part.materialNombre} ·{' '}
                          {part.procesoNombres.join(', ')}
                        </p>
                      </div>
                    </div>
                    <RowLink
                      href={'/catalogo/' + part.numeroParte}
                      label={'Abrir ficha ' + part.numeroParte}
                    />
                  </li>
                ))}
              </ul>
              {totalPages > 1 && (
                <div className="panel-body actions">
                  <span className="small muted">
                    Página {meta.pagina} de {totalPages}
                  </span>
                  {meta.pagina > 1 && (
                    <ButtonLink href={buildPageHref(meta.pagina - 1)} variant="secondary">
                      Anterior
                    </ButtonLink>
                  )}
                  {meta.pagina < totalPages && (
                    <ButtonLink href={buildPageHref(meta.pagina + 1)} variant="secondary">
                      Siguiente
                    </ButtonLink>
                  )}
                </div>
              )}
            </>
          ) : (
            <EmptyState title="Sin resultados">
              No se encontraron componentes con los filtros seleccionados.{' '}
              <Link className="text-link" href="/catalogo">
                Limpiar filtros
              </Link>
            </EmptyState>
          )}
        </Panel>
      </div>
    </>
  );
}

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

function TechnicalHistory({ items }: { items: AntecedenteComponente[] }) {
  return (
    <Panel title="Trazabilidad del componente" icon={CalendarClock}>
      {items.length > 0 ? (
        <div className="panel-body">
          <ol className="timeline">
            {items.map((event) => (
              <li key={`${event.tipo}-${event.id}`}>
                <span className="timeline-icon">
                  <Check size={16} aria-hidden="true" />
                </span>
                <div className="timeline-head">
                  <strong>
                    <Link className="text-link" href={event.enlace}>
                      {event.referencia}
                    </Link>
                  </strong>
                  <time dateTime={event.fecha}>{formatDate(event.fecha)}</time>
                </div>
                <p>{event.detalle}</p>
                <small className="muted mono">
                  {event.tipo === 'fabricacion' ? 'Fabricación' : 'Cotización'}
                </small>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <EmptyState title="Sin historial">
          El componente no tiene antecedentes de cotización o fabricación visibles en tu ámbito.
        </EmptyState>
      )}
    </Panel>
  );
}

function TechnicalDocuments({ part }: { part: ComponenteDetalle }) {
  return (
    <Panel title="Expediente técnico y calidad" icon={FileText}>
      <ul className="records">
        <li>
          <div className="record-copy">
            <strong className="code">PL-{part.numeroParte}</strong>
            <p>
              {part.planoVigente
                ? `Plano · Revisión ${part.planoVigente.revision} · ${part.planoVigente.archivo.nombre}`
                : part.tienePlanoRegistrado && !part.puedeLeerPlano
                  ? 'Plano restringido para tu perfil'
                  : 'Plano no disponible'}
            </p>
          </div>
          {part.planoVigente ? (
            <a
              className="button button--secondary"
              href={`/api/v1/archivos/${part.planoVigente.archivo.id}`}
              download={part.planoVigente.archivo.nombre}
            >
              <Download size={16} aria-hidden="true" />
              Descargar plano
            </a>
          ) : part.tienePlanoRegistrado && !part.puedeLeerPlano ? (
            <Status tone="warning">
              <Lock size={12} aria-hidden="true" />
              Sin permiso de plano
            </Status>
          ) : (
            <Status>Plano no disponible</Status>
          )}
        </li>
        <li>
          <div className="record-copy">
            <strong>Certificado de calidad</strong>
            <p>Disponible al vincularse desde el módulo de Calidad</p>
          </div>
          <Status tone="warning">Pendiente</Status>
        </li>
      </ul>
    </Panel>
  );
}

export function PartView({
  part,
  history,
  tab,
  canEdit,
  canQuote = false,
}: {
  canEdit: boolean;
  canQuote?: boolean;
  part: ComponenteDetalle;
  history: AntecedenteComponente[];
  tab?: string;
}) {
  const selected = tab === 'documentos' || tab === 'historial' ? tab : 'informacion';
  const url = '/catalogo/' + part.numeroParte;
  const tabs = [
    { id: 'informacion', label: 'Información' },
    { id: 'documentos', label: 'Planos y documentos' },
    { id: 'historial', label: 'Historial' },
  ];

  const specItems = [
    { label: 'Material base', value: part.materialNombre },
    { label: 'Procesos', value: part.procesoNombres.join(', ') || 'Sin asignar' },
    {
      label: 'Revisión vigente',
      value: part.planoVigente
        ? part.planoVigente.revision
        : part.tienePlanoRegistrado
          ? 'Restringida'
          : 'Sin plano',
    },
    ...part.dimensiones.map((dim) => ({
      label: dim.nombre,
      value: `${dim.valor} ${dim.unidad}`.trim(),
    })),
  ];

  return (
    <>
      <div className="actions before-heading">
        <ButtonLink href="/catalogo" variant="quiet" icon={ArrowLeft}>
          Catálogo
        </ButtonLink>
        <Status tone="good">Vigente · v{part.version}</Status>
      </div>
      <PageHeading title={part.nombre} eyebrow={part.numeroParte} description={part.descripcion}>
        {canEdit && (<ButtonLink href={url + '/editar'} icon={Ruler}>
          Editar ficha
        </ButtonLink>)}
        {canQuote && (
          <ButtonLink
            href={'/comercial/cotizaciones/nueva?parte=' + part.numeroParte}
            icon={ClipboardList}
            variant="primary"
          >
            Preparar cotización
          </ButtonLink>
        )}
      </PageHeading>
      <div className="stack">
        <nav className="tabs" aria-label="Secciones de la ficha">
          {tabs.map(({ id, label }) => (
            <Link
              key={id}
              className="tab"
              aria-current={id === selected ? 'page' : undefined}
              href={id === 'informacion' ? url : url + '?vista=' + id}
              scroll={false}
            >
              {label}
            </Link>
          ))}
        </nav>
        {selected === 'documentos' && <TechnicalDocuments part={part} />}
        {selected === 'historial' && <TechnicalHistory items={history} />}
        {selected === 'informacion' && (
          <div className="columns columns--balanced">
            <div className="stack">
              <Panel title="Especificaciones metrológicas" icon={Ruler}>
                <div className="panel-body">
                  <DataCells items={specItems} />
                </div>
              </Panel>
              <Panel title="Pieza y plano" icon={FileText}>
                <div className={'panel-body' + (part.planoVigente ? ' media-grid' : '')}>
                  <figure className="media">
                    <Image
                      src={'/media/stitch/' + part.foto + '.webp'}
                      width={512}
                      height={286}
                      alt={part.nombre + ', imagen de referencia'}
                      sizes="(max-width: 600px) 100vw, 42vw"
                    />
                    <figcaption>Referencia visual del componente</figcaption>
                  </figure>
                  {part.planoVigente ? (
                    <figure className="media">
                      <Image
                        src="/media/stitch/plano-ilustrativo.webp"
                        width={512}
                        height={286}
                        alt={`Plano técnico ${part.numeroParte} revisión ${part.planoVigente.revision}`}
                        sizes="(max-width: 600px) 100vw, 42vw"
                      />
                      <figcaption>
                        Plano vigente · {part.planoVigente.revision} ·{' '}
                        <a
                          className="text-link"
                          href={`/api/v1/archivos/${part.planoVigente.archivo.id}`}
                          download={part.planoVigente.archivo.nombre}
                        >
                          Descargar archivo privado
                        </a>
                      </figcaption>
                    </figure>
                  ) : (
                    <Callout
                      title={
                        part.tienePlanoRegistrado && !part.puedeLeerPlano
                          ? 'Plano protegido por permiso'
                          : 'Plano no disponible'
                      }
                      tone="neutral"
                      icon={FileText}
                    >
                      {part.tienePlanoRegistrado && !part.puedeLeerPlano
                        ? 'Tu cuenta puede consultar las especificaciones técnicas, pero carece del permiso catalogo.planos.leer para abrir o descargar el archivo.'
                        : 'Este componente aún no cuenta con una revisión de plano vigente adjunta.'}
                    </Callout>
                  )}
                </div>
              </Panel>
              <TechnicalDocuments part={part} />
            </div>
            <TechnicalHistory items={history} />
          </div>
        )}
      </div>
    </>
  );
}
