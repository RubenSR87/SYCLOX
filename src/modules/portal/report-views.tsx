import { ArrowLeft, Download, Paperclip, Plus, Wrench } from 'lucide-react';
import {
  estadoReporteLabel,
  tipoReporteLabel,
  type ReportePublicoVista,
} from '@/modules/posventa/post-sale-service';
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
import {
  PortalReportFormClient,
  type PortalReportOrderOption,
} from './portal-report-form-client';

export function PortalReports({
  empresaNombre,
  reportes = [],
}: {
  empresaNombre?: string;
  reportes?: ReportePublicoVista[];
}) {
  return (
    <>
      <PageHeading
        title="Mis reportes y encuestas"
        eyebrow={empresaNombre}
        description="Consulta el seguimiento de los reportes e incidencias enviados por tu empresa."
      >
        <ButtonLink href="/portal/reportes/nuevo" variant="primary" icon={Plus}>
          Nuevo reporte
        </ButtonLink>
      </PageHeading>
      <Panel
        title="Reportes registrados"
        icon={Wrench}
        tools={<Status>{reportes.length}</Status>}
      >
        {reportes.length > 0 ? (
          <ul className="records">
            {reportes.map((rep) => {
              const st = estadoReporteLabel(rep.estado);
              return (
                <li key={rep.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {rep.codigo} · {tipoReporteLabel(rep.tipo)}
                    </strong>
                    <p>
                      {rep.pedidoReferencia ? `Pedido ${rep.pedidoReferencia}` : 'Sin pedido vinculado'}
                      {rep.componenteNumeroParte ? ` · ${rep.componenteNumeroParte}` : ''}
                      {' · '}
                      {rep.fechaReporte}
                    </p>
                    <p className="small muted">{rep.observacion}</p>
                  </div>
                  <div className="record-actions">
                    <Status tone={st.tone}>{st.label}</Status>
                    <RowLink href={'/portal/reportes/' + rep.codigo} label={'Ver reporte ' + rep.codigo} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="Aún no has enviado reportes de posventa">
            Cuando registres una incidencia o encuesta sobre alguno de tus pedidos aparecerá aquí para seguimiento.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}

export function PortalReportDetail({ reporte }: { reporte: ReportePublicoVista }) {
  const st = estadoReporteLabel(reporte.estado);

  return (
    <>
      <PageHeading
        title="Reporte de desempeño"
        eyebrow={reporte.codigo}
        description="Consulta el detalle enviado a HANEX y el estado actual de revisión."
      >
        <ButtonLink href="/portal/reportes" icon={ArrowLeft}>
          Mis reportes
        </ButtonLink>
      </PageHeading>
      <Panel
        title="Datos del envío"
        icon={Wrench}
        tools={<Status tone={st.tone}>{st.label}</Status>}
      >
        <div className="panel-body stack">
          <DataCells
            items={[
              { label: 'Tipo', value: tipoReporteLabel(reporte.tipo) },
              { label: 'Pedido', value: reporte.pedidoReferencia ?? 'Pendiente de vínculo' },
              {
                label: 'Componente',
                value: reporte.componenteNumeroParte ?? 'Pendiente de vínculo',
              },
              { label: 'Fecha de registro', value: reporte.fechaReporte },
              {
                label: 'Valoración',
                value: reporte.valoracion !== null ? `${reporte.valoracion} / 5` : 'No registrada',
              },
              {
                label: 'Horas de uso',
                value: reporte.horasUso !== null ? `${reporte.horasUso} h` : 'No informadas',
              },
            ]}
          />
          <div>
            <strong className="small">Detalle reportado</strong>
            <p style={{ marginTop: 6 }}>{reporte.observacion}</p>
          </div>
          {reporte.adjuntos.length > 0 && (
            <div className="stack">
              <strong className="small">Evidencias adjuntas ({reporte.adjuntos.length})</strong>
              <ul className="records">
                {reporte.adjuntos.map((file) => (
                  <li key={file.id}>
                    <div className="record-copy">
                      <strong className="code">
                        <Paperclip size={14} style={{ display: 'inline', marginRight: 6 }} aria-hidden="true" />
                        {file.nombre}
                      </strong>
                      <p className="small muted">
                        {file.tipoMime} · {Math.max(1, Math.round(file.bytes / 1024))} KiB
                      </p>
                    </div>
                    <div className="record-actions">
                      <a
                        className="button button--secondary"
                        href={`/api/v1/archivos/${file.id}`}
                        download={file.nombre}
                      >
                        <Download size={15} aria-hidden="true" />
                        Descargar
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Callout title="Seguimiento en HANEX" tone="neutral">
            Tu reporte fue recibido por el equipo técnico de HANEX. Cuando se complete la revisión interna verás el cambio de estado aquí.
          </Callout>
        </div>
      </Panel>
    </>
  );
}

export function PortalReportForm({
  empresaNombre,
  pedidos = [],
}: {
  empresaNombre?: string;
  pedidos?: PortalReportOrderOption[];
}) {
  return (
    <>
      <PageHeading
        title="Registrar incidencia o encuesta"
        eyebrow={empresaNombre}
        description="Selecciona un pedido de tu empresa y describe lo observado para enviarlo al equipo técnico de HANEX."
      >
        <ButtonLink href="/portal/reportes" icon={ArrowLeft}>
          Mis reportes
        </ButtonLink>
      </PageHeading>
      <Panel title="Desempeño en campo" icon={Wrench}>
        <div className="panel-body">
          {pedidos.length === 0 ? (
            <EmptyState title="Sin pedidos disponibles en tu empresa">
              Acepta primero una cotización publicada para poder asociar un reporte o encuesta de posventa a tu pedido.
            </EmptyState>
          ) : (
            <PortalReportFormClient pedidos={pedidos} />
          )}
        </div>
      </Panel>
    </>
  );
}
