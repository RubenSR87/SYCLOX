'use client';

import { useState, type FormEvent } from 'react';
import { DataCells, Panel, Status } from '@/ui/primitives';
import { attendanceForPeriod, demoEmployees, duration, estimateAttendancePay, type AttendanceReviews } from './attendance-demo';
import { soles } from './finance-demo';

export function AttendancePanel({ canReview }: { canReview: boolean }) {
  const [period, setPeriod] = useState('2026-12');
  const [reviews, setReviews] = useState<AttendanceReviews>({});
  const [rates, setRates] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState('');
  const [approval, setApproval] = useState('');
  const rows = attendanceForPeriod(period, reviews);
  const detail = rows.find((row) => row.id === selected);
  const totals = demoEmployees.map((employee) => {
    const minutes = rows.filter((row) => row.employee.id === employee.id).reduce((sum, row) => sum + row.payable, 0);
    const rate = rates[employee.id] ?? String(employee.rate);
    return { employee, minutes, rate, amount: estimateAttendancePay(rate, minutes) };
  });
  const valid = totals.every(({ amount }) => amount !== null);
  const total = totals.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const approvalKey = JSON.stringify([period, reviews, rates]);
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !canReview) return;
    const values = new FormData(event.currentTarget);
    const entry = String(values.get('entrada') ?? '');
    const exit = String(values.get('salida') ?? '');
    const reason = String(values.get('motivo') ?? '').trim();
    if (duration(entry, exit) === null || !reason) {
      setSelected(detail.id);
      (event.currentTarget.elements.namedItem('salida') as HTMLInputElement).setCustomValidity('Indica una salida posterior a la entrada y un motivo.');
      event.currentTarget.reportValidity();
      return;
    }
    setReviews((current) => ({
      ...current, [detail.id]: [...(current[detail.id] ?? []), { entry, exit, reason, at: new Date().toISOString() }],
    }));
    setSelected('');
  }
  return <div className="stack">
    <Panel title="Conciliación de marcaciones DEMO">
      <p className="muted">Las revisiones y aprobaciones de esta simulación duran hasta recargar la página.</p>
      <label>Periodo <input type="month" value={period} onChange={(event) => { setPeriod(event.target.value); setSelected(''); }} /></label>
      <DataCells items={[
        { label: 'Jornadas', value: String(rows.length) },
        { label: 'Sin validar', value: String(rows.filter((row) => !row.reviewed).length) },
        { label: 'Asistencia', value: `${rows.reduce((sum, row) => sum + (row.minutes ?? 0), 0)} min` },
      ]} />
      {rows.length ? <div className="table-wrap" tabIndex={0} role="region" aria-label="Jornadas DEMO"><table>
        <thead><tr>{['Personal', 'Fecha', 'Entrada', 'Salida', 'Asistencia', 'Estado', 'Detalle'].map((label) =>
          <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>
          <td>{row.employee.name}</td><td>{row.date}</td><td>{row.reviewed?.entry ?? (row.original.entry || 'Sin marcación')}</td>
          <td>{row.reviewed?.exit ?? (row.original.exit || 'Sin marcación')}</td><td>{row.minutes ?? '—'}</td>
          <td><Status tone={row.reviewed ? 'good' : 'neutral'}>{row.state}</Status></td>
          <td><button type="button" className="button button--secondary" onClick={() => setSelected(row.id)}>Ver jornada</button></td>
        </tr>)}</tbody>
      </table></div> : <p>Sin jornadas DEMO en el periodo.</p>}
      {detail && <section className="stack">
        <h3>{detail.employee.name} · {detail.date}</h3>
        <p>Original: {detail.original.entry || 'sin entrada'} – {detail.original.exit || 'sin salida'}{detail.duplicate ? ' · Marcaciones duplicadas' : ''}.</p>
        {detail.punches.length > 0 && <ul>{detail.punches.map((punch, index) =>
          <li key={index}>{punch.kind} · {punch.time}</li>)}</ul>}
        {detail.history.length > 0 && <ul aria-label="Historial de revisiones">{detail.history.map((item, index) =>
          <li key={index}>{item.at} · {item.entry}–{item.exit} · {item.reason}</li>)}</ul>}
        {canReview && <form key={detail.id} onSubmit={review} className="actions"
          onChange={(event) => (event.currentTarget.elements.namedItem('salida') as HTMLInputElement).setCustomValidity('')}>
          <label>Entrada revisada <input type="time" name="entrada" required defaultValue={detail.reviewed?.entry ?? detail.original.entry} /></label>
          <label>Salida revisada <input type="time" name="salida" required defaultValue={detail.reviewed?.exit ?? detail.original.exit} /></label>
          <label>Motivo <input name="motivo" required maxLength={160} /></label>
          <button className="button button--primary">Validar en DEMO</button>
        </form>}
      </section>}
    </Panel>
    <Panel title="Estimación de pagos DEMO">
      <p>Solo cuentan minutos validados. Estimación = minutos computables × tarifa ficticia por hora ÷ 60.</p>
      <p>Las horas productivas pertenecen a Producción. Esta estimación no las utiliza ni calcula descuentos, horas extra o beneficios.</p>
      <ul className="records">{totals.map(({ employee, minutes, rate, amount }) => <li key={employee.id}>
        <span>{employee.name} · {minutes} min computables</span>
        <label>Tarifa DEMO S/ por hora <input type="number" min="0" step="0.01" value={rate} disabled={!canReview}
          onChange={(event) => setRates((current) => ({ ...current, [employee.id]: event.target.value }))} /></label>
        <strong>{amount === null ? 'Tarifa inválida' : soles(amount)}</strong>
      </li>)}</ul>
      <p role="status">Total: {valid ? soles(total) : 'Revisa las tarifas'} · {approval === approvalKey ? 'Aprobado en DEMO' : 'Pendiente de aprobación DEMO'}</p>
      {canReview && <button type="button" className="button button--primary" disabled={!valid || total === 0 || approval === approvalKey}
        onClick={() => setApproval(approvalKey)}>Aprobar estimación DEMO</button>}
    </Panel>
  </div>;
}
