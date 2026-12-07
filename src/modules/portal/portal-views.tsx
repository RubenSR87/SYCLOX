import Link from 'next/link';
import { ArrowLeft, ClipboardList, FileText, Plus, Truck, Wrench } from 'lucide-react';
import { buildPortalClientFlowNav, buildPortalClientFlowSteps } from '@/modules/flujo/workflow-config';
import type { CotizacionPublica } from '@/server/db/types';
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
import type {
  AceptacionCotizacionPortal,
  PedidoPublicoDetalle,
  PedidoPublicoResumen,
} from './portal-service';
import type { SolicitudPublicaDetalle, SolicitudResumen } from './requests-service';
import { PortalAcceptQuoteClient } from './portal-accept-quote-client';
import { PortalRequestFormClient } from './portal-request-form-client';

function formatMoney(importe: string, moneda: string): string {
  const num = Number(importe);
  const formatted = Number.isFinite(num)
    ? new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num)
    : importe;
  return `${moneda} ${formatted}`;
}

function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function requestStatusLabel(estado: SolicitudResumen['estado']): { label: string; tone: Tone } {
  switch (estado) {
    case 'recibida':
      return { label: 'Recibida', tone: 'neutral' };
    case 'en_atencion':
      return { label: 'En atención', tone: 'accent' };
    case 'oferta_publicada':
      return { label: 'Oferta publicada', tone: 'good' };
  }
}

function orderStatusLabel(estado: PedidoPublicoResumen['estado']): { label: string; tone: Tone } {
  switch (estado) {
    case 'aceptado':
      return { label: 'Aceptado', tone: 'neutral' };
    case 'en_fabricacion':
      return { label: 'En fabricación', tone: 'accent' };
    case 'entregado':
      return { label: 'Entregado', tone: 'good' };
  }
}

export function PortalHome({
  empresaNombre,
  totales,
}: {
  empresaNombre: string;
  totales: { solicitudes: number; cotizaciones: number; pedidos: number };
}) {
  const portalSteps = buildPortalClientFlowSteps({ activeStepId: 'inicio', totales });
  return (
    <>
      <PageHeading title="Portal cliente" description={empresaNombre}>
        <ButtonLink href="/portal/solicitudes/nueva" icon={Plus} variant="primary">
          Nueva solicitud
        </ButtonLink>
      </PageHeading>
      <FlowStepper
        eyebrow="Tu flujo con HANEX"
        title="De la solicitud a la entrega y respaldo PDF"
        steps={portalSteps}
        showPrevNext={false}
      />
      <div className="stack">
        <div className="report-grid">
          <Link href="/portal/solicitudes" className="module-card">
            <ClipboardList size={23} />
            <h2>Mis solicitudes ({totales.solicitudes})</h2>
            <p>Revisa el estado de tus requerimientos enviados.</p>
          </Link>
          <Link href="/portal/cotizaciones" className="module-card">
            <FileText size={23} />
            <h2>Cotizaciones ({totales.cotizaciones})</h2>
            <p>Consulta las propuestas publicadas para tu empresa.</p>
          </Link>
          <Link href="/portal/pedidos" className="module-card">
            <Truck size={23} />
            <h2>Mis pedidos ({totales.pedidos})</h2>
            <p>Consulta el estado general y fechas aprobadas.</p>
          </Link>
          <Link href="/portal/reportes" className="module-card">
            <Wrench size={23} />
            <h2>Reportes y encuestas</h2>
            <p>Comparte el desempeño en campo de tus componentes.</p>
          </Link>
        </div>
      </div>
    </>
  );
}

export function PortalSolicitudesList({
  empresaNombre,
  items,
}: {
  empresaNombre: string;
  items: SolicitudResumen[];
}) {
  const nav = buildPortalClientFlowNav({ activeStepId: 'solicitudes' });
  return (
    <>
      <PageHeading title="Mis solicitudes" description={empresaNombre}>
        <ButtonLink href="/portal/solicitudes/nueva" icon={Plus} variant="primary">
          Nueva solicitud
        </ButtonLink>
      </PageHeading>
      <FlowStepper
        eyebrow="Portal cliente"
        title="Etapa 1 · Solicitudes"
        steps={nav.steps}
        previous={nav.previous}
        next={nav.next}
        compact
      />
      <Panel title="Solicitudes registradas" icon={ClipboardList} tools={<Status>{items.length}</Status>}>
        {items.length ? (
          <ul className="records">
            {items.map((record) => {
              const st = requestStatusLabel(record.estado);
              return (
                <li key={record.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {record.codigo}
                      {record.referencia ? ` · ${record.referencia}` : ''}
                    </strong>
                    <p>
                      {record.descripcion} · {record.cantidad} uds.
                    </p>
                  </div>
                  <div className="record-actions">
                    <Status tone={st.tone}>{st.label}</Status>
                    <RowLink
                      href={'/portal/solicitudes/' + record.id}
                      label={'Ver ' + record.codigo}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="Sin solicitudes registradas">
            Aún no has enviado solicitudes de cotización.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}

export function PortalSolicitudDetail({ record }: { record: SolicitudPublicaDetalle }) {
  const st = requestStatusLabel(record.estado);
  const nav = buildPortalClientFlowNav({ activeStepId: 'solicitudes' });
  return (
    <>
      <PageHeading title={record.codigo} eyebrow="Solicitud de cotización" description={record.descripcion}>
        <ButtonLink href="/portal/solicitudes" icon={ArrowLeft}>
          Mis solicitudes
        </ButtonLink>
      </PageHeading>
      <FlowStepper
        eyebrow="Portal cliente"
        title="Etapa 1 · Detalle de solicitud"
        steps={nav.steps}
        previous={nav.previous}
        next={nav.next}
        compact
      />
      <div className="stack">
        <Panel
          title="Resumen para el cliente"
          icon={ClipboardList}
          tools={<Status tone={st.tone}>{st.label}</Status>}
        >
          <div className="panel-body">
            <DataCells
              items={[
                { label: 'Fecha de recepción', value: formatDate(record.creadaEn) },
                { label: 'Cantidad solicitada', value: `${record.cantidad} unidades` },
                { label: 'Referencia', value: record.referencia ?? 'Sin referencia' },
              ]}
            />
          </div>
        </Panel>
        <Panel title="Archivos adjuntos" icon={FileText}>
          {record.adjuntos.length ? (
            <ul className="records">
              {record.adjuntos.map((file) => (
                <li key={file.id}>
                  <div className="record-copy">
                    <strong>{file.nombre}</strong>
                    <p>{file.tipoMime}</p>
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
            <EmptyState title="Sin adjuntos">Esta solicitud no incluye documentos.</EmptyState>
          )}
        </Panel>
      </div>
    </>
  );
}

export function PortalCotizacionesList({
  empresaNombre,
  items,
  aceptaciones = {},
}: {
  empresaNombre: string;
  items: CotizacionPublica[];
  aceptaciones?: Record<string, AceptacionCotizacionPortal>;
}) {
  const nav = buildPortalClientFlowNav({ activeStepId: 'cotizaciones' });
  return (
    <>
      <PageHeading title="Cotizaciones publicadas" description={empresaNombre} />
      <FlowStepper
        eyebrow="Portal cliente"
        title="Etapa 2 · Ofertas, aceptación y comprobante PDF"
        steps={nav.steps}
        previous={nav.previous}
        next={nav.next}
        compact
      />
      <Panel title="Propuestas vigentes" icon={FileText} tools={<Status>{items.length}</Status>}>
        {items.length ? (
          <ul className="records">
            {items.map((record) => {
              const accepted = aceptaciones[record.id];
              return (
                <li key={record.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {record.codigo} · Versión {record.versionPublicada}
                    </strong>
                    <p>
                      {formatMoney(record.importeTotal, record.moneda)} · Fecha aprobada:{' '}
                      {formatDate(record.fechaAprobada)}
                    </p>
                  </div>
                  <div className="record-actions">
                    <Status tone={accepted ? 'good' : 'accent'}>
                      {accepted ? `Aceptada · ${accepted.referencia}` : 'Publicada · Lista para aceptar'}
                    </Status>
                    <RowLink
                      href={'/portal/cotizaciones/' + record.id}
                      label={accepted ? `Ver ${record.codigo}` : `Revisar y aceptar ${record.codigo}`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="Sin cotizaciones publicadas">
            No existen cotizaciones publicadas disponibles para tu empresa.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}

export function PortalCotizacionDetail({
  record,
  aceptacion = null,
}: {
  record: CotizacionPublica;
  aceptacion?: AceptacionCotizacionPortal | null;
}) {
  const nav = buildPortalClientFlowNav({ activeStepId: 'cotizaciones' });
  const importeFormateado = formatMoney(record.importeTotal, record.moneda);
  const fechaAprobadaFormateada = formatDate(record.fechaAprobada);

  return (
    <>
      <PageHeading
        title={record.codigo}
        eyebrow={`Versión publicada ${record.versionPublicada}`}
        description="Condiciones comerciales aprobadas y publicadas para tu empresa."
      >
        <a
          className="button button--secondary"
          href={`/api/v1/cotizaciones/${encodeURIComponent(record.id)}/documentos/comprobante?tipo=boleta`}
          target="_blank"
          rel="noreferrer"
        >
          Descargar comprobante PDF
        </a>
        <ButtonLink href="/portal/cotizaciones" icon={ArrowLeft}>
          Cotizaciones publicadas
        </ButtonLink>
      </PageHeading>
      <FlowStepper
        eyebrow={`Portal cliente · ${record.codigo}`}
        title="Etapa 2 · Oferta, aceptación y paso a seguimiento"
        steps={nav.steps}
        previous={nav.previous}
        next={nav.next}
        compact
      />
      <div className="stack">
        <Panel
          title="Resumen de oferta publicada"
          icon={FileText}
          tools={
            <Status tone={aceptacion ? 'good' : 'accent'}>
              {aceptacion ? `Aceptada · ${aceptacion.referencia}` : 'Publicada'}
            </Status>
          }
        >
          <div className="panel-body stack">
            <DataCells
              items={[
                { label: 'Código', value: record.codigo },
                { label: 'Versión publicada', value: `v${record.versionPublicada}` },
                { label: 'Importe total', value: importeFormateado },
                { label: 'Fecha aprobada', value: fechaAprobadaFormateada },
              ]}
            />
            <PortalAcceptQuoteClient
              cotizacionId={record.id}
              codigo={record.codigo}
              importeFormateado={importeFormateado}
              fechaAprobadaFormateada={fechaAprobadaFormateada}
              initialAceptacion={aceptacion}
            />
          </div>
        </Panel>
      </div>
    </>
  );
}

export function PortalPedidosList({
  empresaNombre,
  items,
}: {
  empresaNombre: string;
  items: PedidoPublicoResumen[];
}) {
  const nav = buildPortalClientFlowNav({ activeStepId: 'pedidos' });
  return (
    <>
      <PageHeading title="Mis pedidos" description={empresaNombre} />
      <FlowStepper
        eyebrow="Portal cliente"
        title="Etapa 3 · Seguimiento de pedidos"
        steps={nav.steps}
        previous={nav.previous}
        next={nav.next}
        compact
      />
      <Panel title="Pedidos aceptados" icon={Truck} tools={<Status>{items.length}</Status>}>
        {items.length ? (
          <ul className="records">
            {items.map((record) => {
              const st = orderStatusLabel(record.estado);
              return (
                <li key={record.id}>
                  <div className="record-copy">
                    <strong className="code">{record.referencia}</strong>
                    <p>
                      {record.cantidadTotal} unidades · Fecha aprobada:{' '}
                      {record.fechaAprobada
                        ? formatDate(record.fechaAprobada)
                        : 'Pendiente de confirmación'}
                    </p>
                  </div>
                  <div className="record-actions">
                    <Status tone={st.tone}>{st.label}</Status>
                    <RowLink
                      href={'/portal/pedidos/' + record.id}
                      label={'Ver ' + record.referencia}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="Sin pedidos registrados">
            Aún no existen pedidos aceptados asociados a tu empresa.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}

export function PortalPedidoDetail({ record }: { record: PedidoPublicoDetalle }) {
  const st = orderStatusLabel(record.estado);
  const nav = buildPortalClientFlowNav({ activeStepId: 'pedidos' });
  return (
    <>
      <PageHeading title={record.referencia} eyebrow="Seguimiento de pedido">
        <ButtonLink href="/portal/pedidos" icon={ArrowLeft}>
          Mis pedidos
        </ButtonLink>
      </PageHeading>
      <FlowStepper
        eyebrow="Portal cliente"
        title="Etapa 3 · Estado del pedido y entregas"
        steps={nav.steps}
        previous={nav.previous}
        next={nav.next}
        compact
      />
      <div className="stack">
        <Panel
          title="Estado general"
          icon={Truck}
          tools={<Status tone={st.tone}>{st.label}</Status>}
        >
          <div className="panel-body">
            <DataCells
              items={[
                { label: 'Estado general', value: st.label },
                { label: 'Cantidad total', value: `${record.cantidadTotal} unidades` },
                {
                  label: 'Fecha aprobada',
                  value: record.fechaAprobada
                    ? formatDate(record.fechaAprobada)
                    : 'Pendiente de confirmación',
                },
              ]}
            />
          </div>
        </Panel>
        <Panel title="Entregas registradas" icon={ClipboardList}>
          {record.entregas.length ? (
            <ul className="records">
              {record.entregas.map((ent) => (
                <li key={ent.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {ent.numeroParte} · {ent.referencia}
                    </strong>
                    <p>Entregado el {formatDate(ent.fechaEntrega)}</p>
                  </div>
                  <ButtonLink
                    href={`/portal/reportes/nuevo?entregaId=${ent.id}`}
                    variant="secondary"
                  >
                    Reportar desempeño
                  </ButtonLink>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Sin entregas confirmadas">
              Las entregas aparecerán aquí cuando el lote sea despachado y liberado.
            </EmptyState>
          )}
        </Panel>
      </div>
    </>
  );
}

export function PortalRequestForm({ defaultEmail }: { defaultEmail?: string } = {}) {
  return (
    <>
      <PageHeading
        title="Solicitar cotización"
        description="Describe qué necesitas fabricar y adjunta la especificación si está disponible."
      >
        <ButtonLink href="/portal/solicitudes" icon={ArrowLeft}>
          Mis solicitudes
        </ButtonLink>
      </PageHeading>
      <FlowStepper
        eyebrow="Portal cliente"
        title="Etapa 1 · Asistente de solicitud"
        steps={buildPortalClientFlowSteps({ activeStepId: 'solicitudes' })}
        compact
        showPrevNext={false}
      />
      <Panel title="Información del requerimiento" icon={FileText}>
        <div className="panel-body">
          <PortalRequestFormClient defaultEmail={defaultEmail} />
        </div>
      </Panel>
    </>
  );
}
