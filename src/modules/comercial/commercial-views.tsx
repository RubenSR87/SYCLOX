import Link from 'next/link';
import { ArrowLeft, FileCheck2, FileText, Plus, ReceiptText } from 'lucide-react';
import { buildCommercialFlowSteps } from '@/modules/flujo/workflow-config';
import { canOpenInternalPage } from '@/modules/identidad/workspace-access';
import type { PermisoCodigo } from '@/server/db/types';
import { FlowStepper } from '@/ui/flow-stepper';
import {
  ButtonLink,
  DataCells,
  EmptyState,
  PageHeading,
  Panel,
  RowLink,
  Status,
  type Tone,
} from '@/ui/primitives';
import type { CotizacionResumen } from './quote-service';
import type { SolicitudComercialDetalle, SolicitudResumen } from '@/modules/portal/requests-service';
import { QuoteDraftCreateClient } from './quote-draft-client';

function quoteStatusMeta(estado: CotizacionResumen['estado']): { label: string; tone: Tone } {
  switch (estado) {
    case 'borrador':
      return { label: 'Borrador', tone: 'accent' };
    case 'pendiente_revision':
      return { label: 'En revisión', tone: 'warning' };
    case 'aprobada':
      return { label: 'Aprobada', tone: 'good' };
    case 'observada':
      return { label: 'Observada', tone: 'warning' };
    case 'rechazada':
      return { label: 'Rechazada', tone: 'danger' };
  }
}

function requestStatusMeta(estado: SolicitudResumen['estado']): { label: string; tone: Tone } {
  switch (estado) {
    case 'recibida':
      return { label: 'Recibida', tone: 'neutral' };
    case 'en_atencion':
      return { label: 'En atención', tone: 'accent' };
    case 'oferta_publicada':
      return { label: 'Oferta publicada', tone: 'good' };
  }
}

export function CommercialHome({ permisos = [] }: { permisos?: readonly PermisoCodigo[] }) {
  const canCreateQuote = !permisos.length || canOpenInternalPage('/comercial/cotizaciones/nueva', permisos);
  const canSolicitudes = !permisos.length || canOpenInternalPage('/comercial/solicitudes', permisos);
  const canCotizaciones = !permisos.length || canOpenInternalPage('/comercial/cotizaciones', permisos);
  const canAprobaciones = !permisos.length || canOpenInternalPage('/comercial/aprobaciones', permisos);
  const flow = permisos.length
    ? buildCommercialFlowSteps({ activeStepId: 'bandeja', permisos })
    : { steps: [], previous: null, next: null };

  return (
    <>
      <PageHeading title="Comercial" description="Organiza solicitudes, cotizaciones, aprobaciones y comprobantes PDF.">
        {canCreateQuote && (
          <ButtonLink href="/comercial/cotizaciones/nueva" variant="primary" icon={Plus}>
            Nueva cotización
          </ButtonLink>
        )}
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo comercial HANEX"
          title="De requerimiento a Boleta / Cotización PDF"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
        />
      )}
      <div className="report-grid">
        {canSolicitudes && (
          <Link className="module-card" href="/comercial/solicitudes">
            <FileText size={21} />
            <h2>Solicitudes</h2>
            <p>Consulta requerimientos recibidos desde el portal.</p>
          </Link>
        )}
        {canCotizaciones && (
          <Link className="module-card" href="/comercial/cotizaciones">
            <ReceiptText size={21} />
            <h2>Cotizaciones y PDF</h2>
            <p>Prepara cálculos, supuestos, versiones y descarga boletas PDF.</p>
          </Link>
        )}
        {canAprobaciones && (
          <Link className="module-card" href="/comercial/aprobaciones">
            <FileCheck2 size={21} />
            <h2>Aprobaciones</h2>
            <p>Revisa decisiones y prepara la versión para publicación.</p>
          </Link>
        )}
      </div>
    </>
  );
}

export function QuoteList({
  items,
  estadoFilter,
  permisos = [],
  canCreateQuote = true,
}: {
  items: CotizacionResumen[];
  estadoFilter: string;
  permisos?: readonly PermisoCodigo[];
  canCreateQuote?: boolean;
}) {
  const flow = permisos.length
    ? buildCommercialFlowSteps({ activeStepId: 'cotizaciones', permisos })
    : { steps: [], previous: null, next: null };

  return (
    <>
      <PageHeading
        title="Cotizaciones"
        description="Consulta las propuestas internas, versiones y comprobantes PDF."
      >
        {canCreateQuote && (
          <ButtonLink href="/comercial/cotizaciones/nueva" variant="primary" icon={Plus}>
            Nueva cotización
          </ButtonLink>
        )}
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo comercial HANEX"
          title="Cotizaciones y emisión PDF"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}
      <div className="stack">
        <Panel title="Filtrar por estado" icon={ReceiptText}>
          <div className="panel-body">
            <form action="/comercial/cotizaciones" className="filter-form">
              <div className="field">
                <label htmlFor="cot-estado">Estado</label>
                <select id="cot-estado" name="estado" defaultValue={estadoFilter}>
                  <option value="">Todos</option>
                  <option value="borrador">Borrador</option>
                  <option value="pendiente_revision">En revisión</option>
                  <option value="aprobada">Aprobada</option>
                  <option value="observada">Observada</option>
                  <option value="rechazada">Rechazada</option>
                </select>
              </div>
              <button className="button button--dark" type="submit">
                Filtrar
              </button>
            </form>
          </div>
        </Panel>

        <Panel
          title="Cotizaciones internas"
          icon={ReceiptText}
          tools={<Status>{items.length} registros</Status>}
        >
          {items.length ? (
            <ul className="records">
              {items.map((item) => {
                const st = quoteStatusMeta(item.estado);
                return (
                  <li key={item.id}>
                    <div className="record-copy">
                      <strong className="code">
                        {item.codigo} · v{item.versionActualNumero}
                      </strong>
                      <p>
                        {item.empresaNombre}
                        {item.referenciaEmite ? ` · ${item.referenciaEmite}` : ''}
                      </p>
                    </div>
                    <div className="record-actions">
                      <Status tone={st.tone}>{st.label}</Status>
                      <RowLink
                        href={'/comercial/cotizaciones/' + item.codigo}
                        label={'Abrir ' + item.codigo}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="Sin cotizaciones">
              No hay cotizaciones registradas con los filtros aplicados.
            </EmptyState>
          )}
        </Panel>
      </div>
    </>
  );
}

export function QuoteDraftForm({
  part = '',
  request = '',
  empresas,
  componentes,
  solicitudes,
  permisos = [],
}: {
  part?: string;
  request?: string;
  empresas: { id: string; nombre: string }[];
  componentes: { id: string; numeroParte: string; nombre: string }[];
  solicitudes: {
    id: string;
    codigo: string;
    empresaId: string;
    empresaNombre: string;
    cantidad: number;
    descripcion: string;
  }[];
  permisos?: readonly PermisoCodigo[];
}) {
  const flow = permisos.length
    ? buildCommercialFlowSteps({ activeStepId: 'cotizaciones', permisos })
    : { steps: [], previous: null, next: null };

  return (
    <>
      <PageHeading
        title="Nueva cotización"
        description="Selecciona el requerimiento o el componente que estimarás."
      >
        <ButtonLink href="/comercial/cotizaciones" icon={ArrowLeft}>
          Cotizaciones
        </ButtonLink>
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo comercial HANEX"
          title="Preparación de borrador v1"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}
      <Panel title="Datos de partida" icon={ReceiptText}>
        <div className="panel-body">
          <QuoteDraftCreateClient
            initialPart={part}
            initialRequest={request}
            empresas={empresas}
            componentes={componentes}
            solicitudes={solicitudes}
          />
        </div>
      </Panel>
    </>
  );
}

export function RequestList({
  items,
  estadoFilter,
  permisos = [],
}: {
  items: SolicitudResumen[];
  estadoFilter: string;
  permisos?: readonly PermisoCodigo[];
}) {
  const flow = permisos.length
    ? buildCommercialFlowSteps({ activeStepId: 'solicitudes', permisos })
    : { steps: [], previous: null, next: null };

  return (
    <>
      <PageHeading
        title="Solicitudes recibidas"
        description="Bandeja del equipo comercial para revisar requerimientos del cliente."
      />
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo comercial HANEX"
          title="Solicitudes de clientes"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}
      <div className="stack">
        <Panel title="Filtrar solicitudes" icon={FileText}>
          <div className="panel-body">
            <form action="/comercial/solicitudes" className="filter-form">
              <div className="field">
                <label htmlFor="sol-estado">Estado</label>
                <select id="sol-estado" name="estado" defaultValue={estadoFilter}>
                  <option value="">Todos</option>
                  <option value="recibida">Recibida</option>
                  <option value="en_atencion">En atención</option>
                  <option value="oferta_publicada">Oferta publicada</option>
                </select>
              </div>
              <button className="button button--dark" type="submit">
                Filtrar
              </button>
            </form>
          </div>
        </Panel>

        <Panel
          title="Solicitudes de cotización"
          icon={FileText}
          tools={<Status>{items.length} registros</Status>}
        >
          {items.length ? (
            <ul className="records">
              {items.map((sol) => {
                const st = requestStatusMeta(sol.estado);
                return (
                  <li key={sol.id}>
                    <div className="record-copy">
                      <strong className="code">{sol.codigo}</strong>
                      <p>
                        {sol.descripcion} · {sol.empresaNombre ?? sol.empresaId} ({sol.cantidad}{' '}
                        uds.)
                      </p>
                    </div>
                    <div className="record-actions">
                      <Status tone={st.tone}>{st.label}</Status>
                      <RowLink
                        href={'/comercial/solicitudes/' + sol.id}
                        label={'Ver solicitud ' + sol.codigo}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="Sin solicitudes">
              No se encontraron solicitudes en tu ámbito.
            </EmptyState>
          )}
        </Panel>
      </div>
    </>
  );
}

export function RequestDetail({
  request,
  permisos = [],
  canCreateQuote = true,
}: {
  request: SolicitudComercialDetalle;
  permisos?: readonly PermisoCodigo[];
  canCreateQuote?: boolean;
}) {
  const st = requestStatusMeta(request.estado);
  const flow = permisos.length
    ? buildCommercialFlowSteps({ activeStepId: 'solicitudes', permisos })
    : { steps: [], previous: null, next: null };

  return (
    <>
      <PageHeading
        title={request.codigo}
        eyebrow={request.empresaNombre}
        description={request.descripcion}
      >
        <ButtonLink href="/comercial/solicitudes" icon={ArrowLeft}>
          Bandeja
        </ButtonLink>
        {canCreateQuote ? (
          <ButtonLink
            href={'/comercial/cotizaciones/nueva?solicitud=' + request.id}
            variant="primary"
            icon={Plus}
          >
            Preparar cotización
          </ButtonLink>
        ) : (
          <ButtonLink href="/comercial/cotizaciones" variant="primary" icon={ReceiptText}>
            Ver cotizaciones y PDF
          </ButtonLink>
        )}
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo comercial HANEX"
          title="Seguimiento de requerimiento"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}
      <div className="stack">
        <Panel
          title="Requerimiento del cliente"
          icon={FileText}
          tools={<Status tone={st.tone}>{st.label}</Status>}
        >
          <div className="panel-body">
            <DataCells
              items={[
                { label: 'Empresa', value: request.empresaNombre },
                { label: 'Cantidad', value: `${request.cantidad} unidades` },
                { label: 'Referencia', value: request.referencia ?? 'Sin referencia' },
                {
                  label: 'Contacto',
                  value:
                    request.contacto?.email ??
                    request.contacto?.nombre ??
                    request.contacto?.telefono ??
                    'Sin contacto',
                },
              ]}
            />
          </div>
        </Panel>

        <Panel title="Archivos adjuntos" icon={FileText}>
          {request.adjuntos.length ? (
            <ul className="records">
              {request.adjuntos.map((file) => (
                <li key={file.id}>
                  <div className="record-copy">
                    <strong>{file.nombre}</strong>
                    <p>
                      {file.tipoMime} · {Math.max(1, Math.round(file.bytes / 1024))} KiB
                    </p>
                  </div>
                  <a
                    className="button button--secondary"
                    href={`/api/v1/archivos/${file.id}`}
                    download={file.nombre}
                  >
                    Descargar
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Sin adjuntos">
              El cliente no adjuntó archivos en esta solicitud.
            </EmptyState>
          )}
        </Panel>
      </div>
    </>
  );
}
