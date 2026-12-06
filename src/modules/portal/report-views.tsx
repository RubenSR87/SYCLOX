import { ArrowLeft, Plus, Wrench } from 'lucide-react';
import { ButtonLink, DataCells, EmptyState, PageHeading, Panel, RowLink, Status } from '@/ui/primitives';
import { PreviewForm } from '@/ui/preview-form';

export const portalReportId = 'REP-0112';

export function PortalReports({
  empresaNombre,
  hasSampleReport = false,
}: {
  empresaNombre?: string;
  hasSampleReport?: boolean;
}) {
  return (
    <>
      <PageHeading
        title="Mis reportes y encuestas"
        eyebrow={empresaNombre}
        description="Consulta el seguimiento de los reportes enviados por tu empresa."
      >
        <ButtonLink href="/portal/reportes/nuevo" variant="primary" icon={Plus}>
          Nuevo reporte
        </ButtonLink>
      </PageHeading>
      <Panel title="Reportes registrados" icon={Wrench}>
        {hasSampleReport ? (
          <ul className="records">
            <li>
              <div className="record-copy">
                <strong className="code">{portalReportId}</strong>
                <p>Reporte de desempeño · Pedido PED-0127</p>
              </div>
              <div className="record-actions">
                <Status tone="warning">Pendiente de revisión</Status>
                <RowLink href={'/portal/reportes/' + portalReportId} label="Ver reporte" />
              </div>
            </li>
          </ul>
        ) : (
          <EmptyState title="Aún no has enviado reportes de posventa">
            Cuando registres una incidencia o encuesta sobre alguno de tus pedidos entregados aparecerá aquí para seguimiento.
          </EmptyState>
        )}
      </Panel>
    </>
  );
}

export function PortalReportDetail() {
  return (
    <>
      <PageHeading
        title="Reporte de desempeño"
        eyebrow={portalReportId}
        description="Consulta la recepción y estado de tu reporte."
      >
        <ButtonLink href="/portal/reportes" icon={ArrowLeft}>
          Mis reportes
        </ButtonLink>
      </PageHeading>
      <Panel
        title="Datos del envío"
        icon={Wrench}
        tools={<Status tone="warning">Pendiente de revisión</Status>}
      >
        <div className="panel-body">
          <DataCells
            items={[
              { label: 'Pedido', value: 'PED-0127' },
              { label: 'Origen', value: 'Portal cliente' },
              { label: 'Horas de uso', value: 'No informadas' },
            ]}
          />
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
  pedidos?: { id: string; referencia: string; estado: string }[];
}) {
  const options = pedidos.map((p) => `${p.referencia} (${p.estado.replace('_', ' ')})`);

  return (
    <>
      <PageHeading
        title="Registrar incidencia o encuesta"
        eyebrow={empresaNombre}
        description="Selecciona un pedido de tu empresa y describe la experiencia con el componente."
      >
        <ButtonLink href="/portal/reportes" icon={ArrowLeft}>
          Mis reportes
        </ButtonLink>
      </PageHeading>
      <Panel title="Desempeño en campo" icon={Wrench}>
        <div className="panel-body">
          {options.length === 0 ? (
            <EmptyState title="Sin pedidos disponibles en tu empresa">
              Acepta primero una cotización publicada para poder asociar un reporte o encuesta de posventa a tu pedido.
            </EmptyState>
          ) : (
            <PreviewForm
              action="Simular envío"
              fields={[
                { name: 'rep-pedido', label: 'Pedido de tu empresa', kind: 'select', options, required: true },
                { name: 'rep-tipo', label: 'Tipo de registro', kind: 'select', options: ['Encuesta', 'Incidencia'], required: true },
                { name: 'rep-valoracion', label: 'Valoración de 1 a 5', kind: 'select', options: ['1', '2', '3', '4', '5'] },
                { name: 'rep-horas', label: 'Horas de uso (opcional)', kind: 'number', min: 0 },
                { name: 'rep-foto', label: 'Foto o evidencia (opcional)', kind: 'file', accept: '.jpg,.jpeg,.png' },
                { name: 'rep-observacion', label: 'Describe lo observado', kind: 'textarea', required: true },
              ]}
            />
          )}
        </div>
      </Panel>
    </>
  );
}
