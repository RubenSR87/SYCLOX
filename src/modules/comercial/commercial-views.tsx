import Link from 'next/link';
import { ArrowLeft, ArrowRight, CircleAlert, FileCheck2, FileText, Plus, ReceiptText } from 'lucide-react';
import { buildCommercialFlowSteps } from '@/modules/flujo/workflow-config';
import { canOpenInternalPage } from '@/modules/identidad/workspace-access';
import type { PermisoCodigo } from '@/server/db/types';
import { FlowStepper } from '@/ui/flow-stepper';
import {
  ButtonLink,
  Callout,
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
import { QuickPublishQuoteButton } from './quick-publish-quote-button';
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
  selectedSolicitud = null,
  pedidosPorCotizacion = {},
  permisos = [],
  canCreateQuote = true,
  canPublish = false,
  canDecide = false,
}: {
  items: CotizacionResumen[];
  estadoFilter: string;
  selectedSolicitud?: SolicitudComercialDetalle | null;
  pedidosPorCotizacion?: Record<string, { referencia: string }>;
  permisos?: readonly PermisoCodigo[];
  canCreateQuote?: boolean;
  canPublish?: boolean;
  canDecide?: boolean;
}) {
  const flow = permisos.length
    ? buildCommercialFlowSteps({
        activeStepId: 'cotizaciones',
        permisos,
        solicitudId: selectedSolicitud?.id,
        solicitudCodigo: selectedSolicitud?.codigo,
      })
    : { steps: [], previous: null, next: null };

  const newQuoteHref = selectedSolicitud
    ? `/comercial/cotizaciones/nueva?solicitud=${encodeURIComponent(selectedSolicitud.id)}`
    : '/comercial/cotizaciones/nueva';

  return (
    <>
      <PageHeading
        title={selectedSolicitud ? `Cotizaciones de ${selectedSolicitud.codigo}` : 'Cotizaciones'}
        eyebrow={selectedSolicitud ? selectedSolicitud.empresaNombre : undefined}
        description={
          selectedSolicitud
            ? selectedSolicitud.descripcion
            : 'Consulta las propuestas internas, versiones y comprobantes PDF.'
        }
      >
        {selectedSolicitud && (
          <ButtonLink href={`/comercial/solicitudes/${selectedSolicitud.id}`} icon={ArrowLeft}>
            Volver a {selectedSolicitud.codigo}
          </ButtonLink>
        )}
        {canCreateQuote && (
          <ButtonLink href={newQuoteHref} variant="primary" icon={Plus}>
            {selectedSolicitud ? `Crear cotización para ${selectedSolicitud.codigo}` : 'Nueva cotización'}
          </ButtonLink>
        )}
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow={selectedSolicitud ? `Flujo comercial · ${selectedSolicitud.codigo}` : 'Flujo comercial HANEX'}
          title="Cotizaciones y emisión PDF"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}
      <div className="stack">
        {selectedSolicitud ? (
          <Callout
            title={`Solicitud seleccionada: ${selectedSolicitud.codigo} (${selectedSolicitud.cantidad} uds.)`}
            icon={FileText}
          >
            Mostrando únicamente las cotizaciones internas asociadas a esta solicitud.{' '}
            <Link className="text-link" href="/comercial/solicitudes">
              Cambiar solicitud en Paso 2
            </Link>{' '}
            ·{' '}
            <Link className="text-link" href="/comercial/cotizaciones">
              Ver todas las cotizaciones
            </Link>
            .
          </Callout>
        ) : (
          <Callout title="Vista general sin filtro por solicitud" icon={CircleAlert}>
            Para seguir el flujo por requerimiento, entra primero al{' '}
            <Link className="text-link" href="/comercial/solicitudes">
              Paso 2 · Solicitudes
            </Link>{' '}
            y selecciona la solicitud del cliente.
          </Callout>
        )}

        <Panel title="Filtrar por estado" icon={ReceiptText}>
          <div className="panel-body">
            <form action="/comercial/cotizaciones" className="filter-form">
              {selectedSolicitud && (
                <input type="hidden" name="solicitud" value={selectedSolicitud.id} />
              )}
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
          title={
            selectedSolicitud
              ? `Cotizaciones internas de ${selectedSolicitud.codigo}`
              : 'Cotizaciones internas'
          }
          icon={ReceiptText}
          tools={<Status>{items.length} registros</Status>}
        >
          {items.length ? (
            <ul className="records">
              {items.map((item) => {
                const st = quoteStatusMeta(item.estado);
                const pedidoAceptado = pedidosPorCotizacion[item.id];
                const isPublished = Boolean(item.versionPublicadaId);
                const readyToPublish = item.estado === 'aprobada' && item.versionPublicadaId !== item.versionActualId;

                let roleHint = 'Borrador interno: calcula costos y envía a revisión.';
                if (item.estado === 'pendiente_revision') {
                  roleHint = canDecide
                    ? 'Listo para tu aprobación en Aprobaciones o dentro de la cotización.'
                    : 'Pendiente de aprobación por Dirección (Javier) o Revisor comercial antes de publicar.';
                } else if (readyToPublish) {
                  roleHint = canPublish
                    ? 'Aprobada por revisión: lista para publicar al cliente desde aquí.'
                    : 'Aprobada: lista para publicación por Comercial o Dirección.';
                } else if (pedidoAceptado) {
                  roleHint = `Confirmada por el cliente (${pedidoAceptado.referencia}). Lista para Planeamiento PCP.`;
                } else if (isPublished) {
                  roleHint = 'Publicada en el Portal del cliente esperando su aceptación.';
                }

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
                      <p className="small muted">{roleHint}</p>
                    </div>
                    <div className="record-actions">
                      <Status tone={st.tone}>{st.label}</Status>
                      {pedidoAceptado ? (
                        <Status tone="good">Aceptada · {pedidoAceptado.referencia}</Status>
                      ) : isPublished ? (
                        <Status tone="good">Publicada al cliente</Status>
                      ) : null}
                      {readyToPublish && canPublish && (
                        <QuickPublishQuoteButton
                          cotizacionId={item.id}
                          versionId={item.versionActualId}
                          codigo={item.codigo}
                        />
                      )}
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
            <EmptyState
              title={
                selectedSolicitud
                  ? `${selectedSolicitud.codigo} aún no tiene cotizaciones internas`
                  : 'Sin cotizaciones'
              }
            >
              {selectedSolicitud ? (
                canCreateQuote ? (
                  'Esta solicitud todavía no cuenta con una cotización interna registrada con los filtros actuales.'
                ) : (
                  'Esta solicitud todavía no cuenta con una cotización interna. Tu perfil tiene acceso de solo consulta en Comercial (no permite crear cotizaciones); Comercial (Cesia) o Dirección (Javier) debe generarla.'
                )
              ) : (
                'No hay cotizaciones registradas con los filtros aplicados.'
              )}
              {selectedSolicitud && (
                <div className="actions" style={{ marginTop: '12px' }}>
                  {canCreateQuote && (
                    <ButtonLink href={newQuoteHref} variant="primary" icon={Plus}>
                      Crear cotización para {selectedSolicitud.codigo}
                    </ButtonLink>
                  )}
                  <ButtonLink href="/comercial/cotizaciones" variant="secondary">
                    Ver todas las cotizaciones
                  </ButtonLink>
                  {!canCreateQuote && (
                    <ButtonLink href="/comercial/solicitudes" variant="quiet">
                      Elegir otra solicitud
                    </ButtonLink>
                  )}
                </div>
              )}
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
    referencia?: string | null;
  }[];
  permisos?: readonly PermisoCodigo[];
}) {
  const matchedReq = solicitudes.find((s) => s.id === request || s.codigo === request);
  const flow = permisos.length
    ? buildCommercialFlowSteps({
        activeStepId: 'cotizaciones',
        permisos,
        solicitudId: matchedReq?.id,
        solicitudCodigo: matchedReq?.codigo,
      })
    : { steps: [], previous: null, next: null };

  return (
    <>
      <PageHeading
        title="Nueva cotización"
        description="Selecciona el requerimiento o el componente que estimarás."
      >
        <ButtonLink
          href={matchedReq ? `/comercial/cotizaciones?solicitud=${matchedReq.id}` : '/comercial/cotizaciones'}
          icon={ArrowLeft}
        >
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
  empresasAlcance = [],
}: {
  items: SolicitudResumen[];
  estadoFilter: string;
  permisos?: readonly PermisoCodigo[];
  empresasAlcance?: string[];
}) {
  const flow = permisos.length
    ? buildCommercialFlowSteps({
        activeStepId: 'solicitudes',
        permisos,
        requireSolicitudForNext: true,
      })
    : { steps: [], previous: null, next: null, nextDisabledReason: undefined };

  return (
    <>
      <PageHeading
        title="Solicitudes recibidas"
        description="Selecciona una solicitud para revisar su resumen y continuar al Paso 3 (Cotizaciones)."
      />
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo comercial HANEX"
          title="Paso 2 · Selecciona una solicitud para cotizar"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          nextDisabledReason={flow.nextDisabledReason}
          compact
        />
      )}
      <div className="stack">
        {empresasAlcance.length > 0 && (
          <p className="small muted">
            Empresas visibles en tu alcance: <strong>{empresasAlcance.join(', ')}</strong>
          </p>
        )}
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
                        label={'Seleccionar ' + sol.codigo}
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
  cotizacionesCount = 0,
  publishedCount = 0,
}: {
  request: SolicitudComercialDetalle;
  permisos?: readonly PermisoCodigo[];
  canCreateQuote?: boolean;
  cotizacionesCount?: number;
  publishedCount?: number;
}) {
  const st = requestStatusMeta(request.estado);
  const flow = permisos.length
    ? buildCommercialFlowSteps({
        activeStepId: 'solicitudes',
        permisos,
        solicitudId: request.id,
        solicitudCodigo: request.codigo,
      })
    : { steps: [], previous: null, next: null };

  const quotesForRequestHref = `/comercial/cotizaciones?solicitud=${encodeURIComponent(request.id)}`;

  return (
    <>
      <PageHeading
        title={request.codigo}
        eyebrow={request.empresaNombre}
        description={request.descripcion}
      >
        <ButtonLink href="/comercial/solicitudes" icon={ArrowLeft}>
          Solicitudes
        </ButtonLink>
        <ButtonLink href={quotesForRequestHref} variant="primary" icon={ArrowRight}>
          Siguiente: Cotizaciones de {request.codigo} ({cotizacionesCount})
        </ButtonLink>
        {canCreateQuote ? (
          <ButtonLink
            href={'/comercial/cotizaciones/nueva?solicitud=' + request.id}
            variant="secondary"
            icon={Plus}
          >
            Preparar nueva cotización
          </ButtonLink>
        ) : (
          <ButtonLink href="/comercial/cotizaciones" variant="secondary" icon={ReceiptText}>
            Ver todas las cotizaciones
          </ButtonLink>
        )}
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow={`Flujo comercial · ${request.codigo}`}
          title={`Resumen de ${request.codigo} · Paso 3 desbloqueado`}
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}
      <div className="stack">
        <Callout
          title={
            cotizacionesCount > 0
              ? `Cotizaciones internas asociadas: ${cotizacionesCount}`
              : 'Sin cotizaciones internas asociadas todavía'
          }
          tone={publishedCount > 0 ? 'good' : 'neutral'}
          icon={ReceiptText}
        >
          {cotizacionesCount > 0
            ? `Esta solicitud ya registra ${cotizacionesCount} cotización(es) interna(s)${publishedCount > 0 ? ` (${publishedCount} publicada(s) al cliente)` : ''}. Usa "Siguiente: Cotizaciones de ${request.codigo}" para ver su estado o publicarlas.`
            : canCreateQuote
              ? `Aún no hay cotizaciones para ${request.codigo}. Avanza al Paso 3 ("Cotizaciones de ${request.codigo}") o pulsa "Preparar nueva cotización" para estimar costos.`
              : `Aún no hay cotizaciones internas para ${request.codigo}. Tu perfil tiene acceso de solo consulta en Comercial; Comercial (Cesia) o Dirección (Javier) debe preparar la cotización.`}
        </Callout>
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
