import {
  ArrowLeft,
  CalendarClock,
  ClipboardList,
  Download,
  FileCheck2,
  Paperclip,
  Plus,
  Wrench,
} from 'lucide-react';
import { buildOperationalStageFlow } from '@/modules/flujo/workflow-config';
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
} from '@/ui/primitives';
import {
  PostSaleCreateFormClient,
  PostSaleEvaluationClient,
} from './post-sale-client';
import {
  estadoReporteLabel,
  fuenteReporteLabel,
  tipoReporteLabel,
  type ReportePosventaDetalle,
  type ReportePosventaVista,
} from './post-sale-service';

export function PostSaleList({
  reportes = [],
  canCreate = false,
  permisos = [],
}: {
  reportes?: ReportePosventaVista[];
  canCreate?: boolean;
  permisos?: readonly PermisoCodigo[];
}) {
  const flow = permisos.length
    ? buildOperationalStageFlow({ activeStageId: 'posventa', permisos })
    : { steps: [], previous: null, next: null };

  const pendientes = reportes.filter((r) => r.estado === 'pendiente');
  const revisados = reportes.filter((r) => r.estado !== 'pendiente');

  return (
    <div className="panel-stack">
      <PageHeading
        title="Seguimiento posventa"
        description="Consulta reportes e incidencias enviadas desde el Portal Cliente o registradas en campo, y registra evaluaciones técnicas."
      >
        {canCreate && (
          <ButtonLink href="/posventa/nuevo" icon={Plus} variant="primary">
            Registrar reporte
          </ButtonLink>
        )}
      </PageHeading>
      {flow.steps.length > 0 && (
        <FlowStepper
          eyebrow="Flujo operativo HANEX"
          title="Posventa y retroalimentación"
          steps={flow.steps}
          previous={flow.previous}
          next={flow.next}
          compact
        />
      )}

      <Panel
        title="Reportes pendientes de evaluación"
        icon={Wrench}
        tools={<Status tone={pendientes.length ? 'warning' : 'neutral'}>{pendientes.length}</Status>}
      >
        {pendientes.length === 0 ? (
          <EmptyState title="No hay reportes pendientes de evaluación">
            Cuando un cliente envíe una incidencia desde el Portal Cliente o registres un seguimiento interno aparecerá aquí para su revisión.
          </EmptyState>
        ) : (
          <ul className="records">
            {pendientes.map((rep) => {
              const st = estadoReporteLabel(rep.estado);
              return (
                <li key={rep.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {rep.codigo} · {tipoReporteLabel(rep.tipo)} · {fuenteReporteLabel(rep.fuente)}
                    </strong>
                    <p>
                      {rep.empresaNombre}
                      {rep.pedidoReferencia ? ` · Pedido ${rep.pedidoReferencia}` : ''}
                      {rep.componenteNumeroParte ? ` · ${rep.componenteNumeroParte}` : ''}
                      {' · '}
                      {rep.fechaReporte}
                    </p>
                    <p className="small muted">{rep.observacion}</p>
                  </div>
                  <div className="record-actions">
                    <Status tone={st.tone}>{st.label}</Status>
                    <RowLink href={'/posventa/' + rep.codigo} label={'Revisar reporte ' + rep.codigo} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {revisados.length > 0 && (
        <Panel
          title="Historial evaluado"
          icon={FileCheck2}
          tools={<Status tone="good">{revisados.length}</Status>}
        >
          <ul className="records">
            {revisados.map((rep) => {
              const st = estadoReporteLabel(rep.estado);
              return (
                <li key={rep.id}>
                  <div className="record-copy">
                    <strong className="code">
                      {rep.codigo} · {tipoReporteLabel(rep.tipo)} · {fuenteReporteLabel(rep.fuente)}
                    </strong>
                    <p>
                      {rep.empresaNombre}
                      {rep.pedidoReferencia ? ` · Pedido ${rep.pedidoReferencia}` : ''}
                      {rep.componenteNumeroParte ? ` · ${rep.componenteNumeroParte}` : ''}
                      {' · '}
                      {rep.fechaReporte}
                    </p>
                    <p className="small muted">{rep.observacion}</p>
                  </div>
                  <div className="record-actions">
                    <Status tone={st.tone}>{st.label}</Status>
                    <RowLink href={'/posventa/' + rep.codigo} label={'Ver detalle ' + rep.codigo} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export function PostSaleDetail({
  reporte,
  canEvaluate = false,
}: {
  reporte: ReportePosventaDetalle;
  canEvaluate?: boolean;
}) {
  const st = estadoReporteLabel(reporte.estado);

  return (
    <>
      <PageHeading
        title="Evaluación del reporte"
        eyebrow={reporte.codigo}
        description="Revisa la información original recibida antes de emitir una conclusión técnica."
      >
        <ButtonLink href="/posventa" icon={ArrowLeft}>
          Posventa
        </ButtonLink>
      </PageHeading>
      <div className="columns">
        <Panel
          title="Reporte original"
          icon={ClipboardList}
          tools={<Status tone={st.tone}>{st.label}</Status>}
        >
          <div className="panel-body stack">
            <DataCells
              items={[
                { label: 'Origen', value: fuenteReporteLabel(reporte.fuente) },
                { label: 'Tipo', value: tipoReporteLabel(reporte.tipo) },
                { label: 'Empresa', value: reporte.empresaNombre },
                { label: 'Pedido', value: reporte.pedidoReferencia ?? 'Pendiente de vínculo' },
                { label: 'Pieza', value: reporte.componenteNumeroParte ?? 'Pendiente de vínculo' },
                {
                  label: 'Entrega vinculada',
                  value: reporte.entregaReferencia ?? 'Pendiente de vínculo',
                },
                { label: 'Fecha del reporte', value: reporte.fechaReporte },
                {
                  label: 'Horas de uso',
                  value: reporte.horasUso !== null ? `${reporte.horasUso} h` : 'No disponibles',
                },
                {
                  label: 'Valoración',
                  value: reporte.valoracion !== null ? `${reporte.valoracion} / 5` : 'No registrada',
                },
              ]}
            />
            <div>
              <strong className="small">Texto recibido</strong>
              <p style={{ marginTop: 6 }}>{reporte.observacion}</p>
            </div>
            {reporte.adjuntos.length > 0 && (
              <div className="stack">
                <strong className="small">Evidencia adjunta ({reporte.adjuntos.length})</strong>
                <ul className="records">
                  {reporte.adjuntos.map((file) => (
                    <li key={file.id}>
                      <div className="record-copy">
                        <strong className="code">
                          <Paperclip
                            size={14}
                            style={{ display: 'inline', marginRight: 6 }}
                            aria-hidden="true"
                          />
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
            <Callout title="Integridad del reporte original" tone="neutral">
              El registro original conserva su fuente ({fuenteReporteLabel(reporte.fuente)}) y su descripción literal. Cada evaluación técnica se registra por separado.
            </Callout>
          </div>
        </Panel>
        <Panel title="Evaluación y recomendación" icon={FileCheck2}>
          <div className="panel-body">
            <PostSaleEvaluationClient
              reporteId={reporte.id}
              initialEstado={reporte.estado}
              initialVersion={reporte.version}
              initialEvaluaciones={reporte.evaluaciones}
              canEvaluate={canEvaluate}
            />
          </div>
        </Panel>
      </div>
    </>
  );
}

export function PostSaleForm({
  empresas,
  pedidos,
  componentes,
}: {
  empresas: { id: string; nombre: string }[];
  pedidos: { id: string; referencia: string; empresaId: string }[];
  componentes: { id: string; numeroParte: string; nombre: string }[];
}) {
  return (
    <>
      <PageHeading
        title="Registrar información de campo"
        description="Conserva la fuente y vincula el cliente, pedido o componente cuando estén identificados."
      >
        <ButtonLink href="/posventa" icon={ArrowLeft}>
          Posventa
        </ButtonLink>
      </PageHeading>
      <Panel title="Datos reportados" icon={CalendarClock}>
        <div className="panel-body">
          <PostSaleCreateFormClient
            empresas={empresas}
            pedidos={pedidos}
            componentes={componentes}
          />
        </div>
      </Panel>
    </>
  );
}
