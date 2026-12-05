'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Panel, Status } from '@/ui/primitives';
import type { listTechnical } from './technical-service';

export function TechnicalPanel({ data, canEdit, canApprove }: {
  data: Awaited<ReturnType<typeof listTechnical>>;
  canEdit: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  async function command(input: Record<string, unknown>) {
    if (pending) return;
    setPending(true);
    setFeedback('');
    try {
      const response = await fetch('/api/v1/produccion/preparaciones', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
      });
      const result = await response.json();
      setFeedback(response.ok ? 'Preparación actualizada.' : result.detail ?? 'No se pudo actualizar.');
      if (response.ok || response.status === 409) router.refresh();
    } catch { setFeedback('No se pudo conectar con el servidor.'); }
    finally { setPending(false); }
  }
  return <Panel title={`Documentación de ${data.orden} · ${data.componente}`}>
    <p>Plano PDF confirmado del catálogo: {data.planoVigente ?? 'Sin plano vigente'}.</p>
    {canEdit && data.planoVigente && <button className="button button--primary" type="button" disabled={pending}
      onClick={() => void command({ accion: 'crear', orden: data.orden })}>Preparar revisión del plano vigente</button>}
    <p role="status">{feedback}</p>
    {data.preparations.length === 0 && <p>Esta orden todavía no tiene revisiones técnicas.</p>}
    <ul className="records">{data.preparations.map((item) => <li key={item.id}>
      <div className="stack">
        <strong>Revisión {item.revision}</strong>
        <Status tone={item.estado === 'aprobada' ? 'good' : 'neutral'}>{item.estado.replace('_', ' ')}</Status>
        <a href={`/api/v1/produccion/preparaciones?documento=${item.id}`}>Descargar {item.documento}</a>
        <details><summary>Historial de la revisión</summary><ol>{item.historial.map((entry, index) =>
          <li key={index}>{entry.accion} · {entry.actorId} · {entry.fecha}</li>)}</ol></details>
        {data.bindings.filter((link) => link.preparacionId === item.id).map((link) => (
          <p key={link.operacionId}>Vinculada a operación {data.operations.find((op) => op.id === link.operacionId)?.secuencia ?? 'archivada'}</p>
        ))}
      </div>
      <div className="actions">
        {canEdit && item.estado === 'pendiente' && <button type="button" className="button button--secondary" disabled={pending}
          onClick={() => void command({ accion: 'enviar', revisionId: item.id, version: item.version })}>Enviar a revisión</button>}
        {canApprove && item.estado === 'en_revision' && <button type="button" className="button button--primary" disabled={pending}
          onClick={() => void command({ accion: 'aprobar', revisionId: item.id, version: item.version })}>Aprobar revisión</button>}
        {canApprove && item.estado === 'aprobada' && data.operations
          .filter((op) => !data.bindings.some((link) => link.operacionId === op.id))
          .map((op) => <button key={op.id} type="button" className="button button--secondary" disabled={pending}
            onClick={() => void command({ accion: 'vincular', revisionId: item.id, version: item.version, operacionId: op.id })}>
            Vincular a operación {op.secuencia}
          </button>)}
      </div>
    </li>)}</ul>
  </Panel>;
}
