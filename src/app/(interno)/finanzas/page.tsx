import Link from 'next/link';
import { buildFinanceFlowSteps } from '@/modules/flujo/workflow-config';
import { consultarFinanzasDemo, soles } from '@/modules/finanzas/finance-demo';
import { requireInternalPageAccess } from '@/server/auth/guards';
import { FlowStepper } from '@/ui/flow-stepper';
import { DataCells, PageHeading, Panel, Status } from '@/ui/primitives';
import { queryValue } from '@/ui/query';

export default async function FinancePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireInternalPageAccess('/finanzas');
  const params = await searchParams;
  const tipo = queryValue(params.tipo);
  const estado = queryValue(params.estado);
  const q = queryValue(params.q);
  const result = consultarFinanzasDemo(tipo, estado, q);
  const flow = buildFinanceFlowSteps({
    activeStepId: 'movimientos',
    permisos: actor.permisos,
  });

  return <>
    <PageHeading title="Administración y Finanzas" eyebrow="DEMO · Solo consulta"
      description="Movimientos ficticios. Los indicadores corresponden a los filtros de la tabla.">
      <Link href="/finanzas/asistencia" className="button button--secondary">Asistencia y pagos DEMO</Link>
    </PageHeading>
    <FlowStepper
      eyebrow="Flujo de Administración y Finanzas"
      title="Finanzas y Asistencia"
      steps={flow.steps}
      previous={flow.previous}
      next={flow.next}
      compact
    />
    <Panel title="Resumen de movimientos">
      <DataCells items={[
        { label: 'Por cobrar', value: soles(result.porCobrar) },
        { label: 'Por pagar', value: soles(result.porPagar) },
        { label: 'Cobros registrados', value: soles(result.cobrados) },
        { label: 'Documentos pendientes', value: String(result.pendientes) },
      ]} />
    </Panel>
    <Panel title="Movimientos financieros DEMO">
      <form method="get" className="actions">
        <label>Tipo <select name="tipo" defaultValue={tipo}>
          <option value="">Todos</option><option value="cobro">Cobro</option><option value="pago">Pago</option>
        </select></label>
        <label>Estado <select name="estado" defaultValue={estado}>
          <option value="">Todos</option><option value="pendiente">Pendiente</option><option value="registrado">Registrado</option>
        </select></label>
        <label>Buscar <input name="q" defaultValue={q} placeholder="Documento, tercero o concepto" /></label>
        <button className="button button--primary">Filtrar</button>
        <Link href="/finanzas" className="button button--secondary">Limpiar</Link>
      </form>
      {result.items.length === 0 ? <p>No hay movimientos para esos filtros.</p> : (
        <div className="table-wrap" role="region" aria-label="Movimientos financieros" tabIndex={0}>
          <table aria-label="Movimientos financieros DEMO">
            <thead><tr>{['Tipo', 'Tercero', 'Documento', 'Concepto', 'Importe', 'Fecha', 'Vencimiento', 'Estado'].map((label) =>
              <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{result.items.map((item) => <tr key={item.id}>
              <td>{item.tipo}</td><td>{item.tercero}</td>
              <td><Link href={`/finanzas/${item.id}`}>{item.documento}</Link></td><td>{item.concepto}</td>
              <td>{soles(item.centimos)}</td><td>{item.fecha}</td><td>{item.vence}</td>
              <td><Status tone={item.estado === 'pendiente' ? 'warning' : 'good'}>{item.estado}</Status></td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </Panel>
  </>;
}
