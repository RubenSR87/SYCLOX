'use client';

import { useState, type FormEvent } from 'react';
import { ButtonLink } from '@/ui/primitives';

const fields = ['origen', 'orden', 'materialId', 'unidad', 'fecha', 'cantidad'];
type Preview = { columns: string[]; mapping: Record<string, string>; huella: string;
  validas: number; rechazadas: number; revision: number; issues: { fila: number; mensaje: string }[]; muestra: string[][] };

export function ImportForm() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState(false);

  async function send(confirm: boolean) {
    if (!file || pending) return;
    setStatus('');
    setPending(true);
    try {
      const form = new FormData();
      form.set('archivo', file);
      form.set('area', 'materiales');
      form.set('mapping', JSON.stringify(mapping));
      if (confirm && preview) form.set('huella', preview.huella);
      const response = await fetch('/api/v1/materiales/importaciones', { method: 'POST', body: form });
      const result = await response.json();
      if (!response.ok) {
        setStatus(result.detail ?? 'No se pudo procesar la importación.');
        if (confirm) setDirty(true);
      } else if (confirm) {
        setPreview(null);
        setStatus(`Importación ${result.data.id}: ${result.data.importadas} consumos registrados.`);
      } else {
        setPreview(result.data);
        setMapping(result.data.mapping);
        setDirty(false);
      }
    } catch {
      setStatus('No se pudo conectar con el servidor. Comprueba tu conexión y reintenta.');
    } finally {
      setPending(false);
    }
  }

  function report() {
    if (!preview) return;
    const csv = ['fila,mensaje', ...preview.issues.map(({ fila, mensaje }) => `${fila},"${mensaje.replaceAll('"', '""')}"`)].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'errores-importacion.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(false);
  }

  return <div className="stack">
    <form className="filter-form" onSubmit={submit}>
      <label>Proceso <select name="area" defaultValue="materiales"><option value="materiales">Materiales · Consumos</option></select></label>
      <label>Archivo Excel o CSV <input type="file" accept=".xlsx,.csv" disabled={pending} required onChange={(event) => {
        setFile(event.target.files?.[0] ?? null); setPreview(null); setMapping({}); setStatus('');
      }} /></label>
      <button className="button button--primary" disabled={!file || pending}>{pending ? 'Procesando…' : 'Validar y previsualizar'}</button>
      <ButtonLink href="/plantillas/consumos-demo.xlsx">Plantilla DEMO Excel</ButtonLink>
      <ButtonLink href="/plantillas/consumos-demo.csv">Plantilla DEMO CSV</ButtonLink>
    </form>
    <p role="status">{status}</p>
    {preview && <>
      <div className="filter-form">{fields.map((field) => <label key={field}>{field}
        <select value={mapping[field] ?? ''} disabled={pending} onChange={(event) => {
          const value = event.target.value;
          setMapping((current) => ({ ...current, [field]: value })); setDirty(true);
        }}><option value="">Sin asignar</option>{preview.columns.map((column) => <option key={column}>{column}</option>)}</select>
      </label>)}</div>
      {dirty ? <p>Vuelve a validar para actualizar la vista previa.</p>
        : <p>{preview.validas} válidas · {preview.rechazadas} rechazadas · {preview.revision} en revisión</p>}
      <div className="table-wrap" role="region" aria-label="Muestra de filas" tabIndex={0}><table>
        <thead><tr>{preview.columns.map((column) => <th scope="col" key={column}>{column}</th>)}</tr></thead>
        <tbody>{preview.muestra.map((row, index) => <tr key={index}>{preview.columns.map((col, column) => <td key={col}>{row[column]}</td>)}</tr>)}</tbody>
      </table></div>
      {preview.issues.length > 0 && <ul>{preview.issues.slice(0, 10).map((issue) => <li key={issue.fila}>Fila {issue.fila}: {issue.mensaje}</li>)}</ul>}
      <div className="actions">
        {preview.issues.length > 0 && <button type="button" className="button button--secondary" onClick={report}>Descargar informe de errores</button>}
        <button type="button" className="button button--primary" onClick={() => void send(true)}
          disabled={dirty || pending || preview.issues.length > 0 || preview.validas === 0}>Confirmar importación</button>
      </div>
    </>}
  </div>;
}
