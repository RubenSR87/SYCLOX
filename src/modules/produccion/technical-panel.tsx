'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  History,
  Link2,
  Plus,
  Send,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Callout, DataCells, EmptyState, Panel, Status, type Tone } from '@/ui/primitives';
import type { listTechnical } from './technical-service';

function revisionStatusBadge(estado: string): { label: string; tone: Tone } {
  switch (estado) {
    case 'aprobada':
      return { label: 'Aprobada', tone: 'good' };
    case 'en_revision':
      return { label: 'En revisión', tone: 'accent' };
    default:
      return { label: 'Pendiente de envío', tone: 'warning' };
  }
}

export function TechnicalPanel({
  data,
  canEdit,
  canApprove,
}: {
  data: Awaited<ReturnType<typeof listTechnical>>;
  canEdit: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'good' | 'danger'; text: string } | null>(null);

  async function command(input: Record<string, unknown>) {
    if (pending) return;
    setPending(true);
    setFeedback(null);
    try {
      const response = await fetch('/api/v1/produccion/preparaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const result = (await response.json().catch(() => null)) as { detail?: string } | null;
      if (response.ok) {
        setFeedback({ tone: 'good', text: 'Preparación documental actualizada.' });
      } else {
        setFeedback({
          tone: 'danger',
          text: result?.detail ?? 'No se pudo actualizar la preparación técnica.',
        });
      }
      if (response.ok || response.status === 409) router.refresh();
    } catch {
      setFeedback({ tone: 'danger', text: 'No se pudo conectar con el servidor.' });
    } finally {
      setPending(false);
    }
  }

  return (
    <Panel
      title={`Documentación técnica · ${data.orden}`}
      icon={FileText}
      tools={
        canEdit && data.planoVigente ? (
          <button
            className="button button--primary"
            type="button"
            disabled={pending}
            onClick={() => void command({ accion: 'crear', orden: data.orden })}
          >
            <Plus size={16} aria-hidden="true" />
            Preparar revisión del plano vigente
          </button>
        ) : (
          <Status tone={data.planoVigente ? 'good' : 'warning'}>
            {data.planoVigente ? `Plano vigente ${data.planoVigente}` : 'Sin plano vigente'}
          </Status>
        )
      }
    >
      <div className="panel-body stack">
        <DataCells
          items={[
            { label: 'Orden', value: <span className="code">{data.orden}</span> },
            { label: 'Componente', value: `${data.componente} · ${data.componenteNombre}` },
            {
              label: 'Plano PDF del catálogo',
              value: data.planoVigente ? `Revisión ${data.planoVigente}` : 'Sin plano confirmado',
            },
            { label: 'Revisiones asociadas', value: data.preparations.length },
            { label: 'Vínculos en taller', value: data.bindings.length },
          ]}
        />

        {feedback && (
          <div role={feedback.tone === 'danger' ? 'alert' : 'status'}>
            <Callout
              title={feedback.tone === 'danger' ? 'Acción no completada' : 'Preparación actualizada'}
              tone={feedback.tone}
              icon={feedback.tone === 'danger' ? AlertTriangle : CheckCircle2}
            >
              {feedback.text}
            </Callout>
          </div>
        )}

        {data.preparations.length === 0 ? (
          <EmptyState title="Esta orden todavía no tiene revisiones técnicas">
            {data.planoVigente
              ? canEdit
                ? 'Pulsa "Preparar revisión del plano vigente" para generar el paquete documental de esta orden.'
                : 'Aún no se ha preparado una revisión técnica para esta orden.'
              : 'El componente de esta orden no tiene un plano PDF confirmado en el catálogo.'}
          </EmptyState>
        ) : (
          <ul className="records">
            {data.preparations.map((item) => {
              const badge = revisionStatusBadge(item.estado);
              const linkedOps = data.bindings
                .filter((link) => link.preparacionId === item.id)
                .map((link) => data.operations.find((op) => op.id === link.operacionId))
                .filter((op): op is NonNullable<typeof op> => Boolean(op));
              const availableOps = data.operations.filter(
                (op) => !data.bindings.some((link) => link.operacionId === op.id),
              );

              return (
                <li key={item.id} style={{ display: 'grid', gap: 12 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <div className="actions">
                      <strong className="code">Revisión {item.revision}</strong>
                      <Status tone={badge.tone}>{badge.label}</Status>
                      <span className="small muted">v{item.version}</span>
                    </div>

                    <a
                      className="button button--secondary"
                      href={`/api/v1/produccion/preparaciones?documento=${encodeURIComponent(item.id)}`}
                    >
                      <Download size={15} aria-hidden="true" />
                      Descargar {item.documento}
                    </a>
                  </div>

                  {linkedOps.length > 0 && (
                    <div className="actions">
                      <span className="small muted">Vinculada a:</span>
                      {linkedOps.map((op) => (
                        <Status key={op.id} tone="good">
                          <Link2 size={12} aria-hidden="true" />
                          Sec. {op.secuencia} · {op.procesoNombre} ({op.operarioNombre})
                        </Status>
                      ))}
                    </div>
                  )}

                  {(canEdit || canApprove) && (
                    <div className="actions">
                      {canEdit && item.estado === 'pendiente' && (
                        <button
                          type="button"
                          className="button button--primary"
                          disabled={pending}
                          onClick={() =>
                            void command({
                              accion: 'enviar',
                              revisionId: item.id,
                              version: item.version,
                            })
                          }
                        >
                          <Send size={15} aria-hidden="true" />
                          Enviar a revisión
                        </button>
                      )}

                      {canApprove && item.estado === 'en_revision' && (
                        <button
                          type="button"
                          className="button button--primary"
                          disabled={pending}
                          onClick={() =>
                            void command({
                              accion: 'aprobar',
                              revisionId: item.id,
                              version: item.version,
                            })
                          }
                        >
                          <CheckCircle2 size={15} aria-hidden="true" />
                          Aprobar revisión
                        </button>
                      )}

                      {canApprove &&
                        item.estado === 'aprobada' &&
                        availableOps.map((op) => (
                          <button
                            key={op.id}
                            type="button"
                            className="button button--secondary"
                            disabled={pending}
                            onClick={() =>
                              void command({
                                accion: 'vincular',
                                revisionId: item.id,
                                version: item.version,
                                operacionId: op.id,
                              })
                            }
                          >
                            <Link2 size={15} aria-hidden="true" />
                            Vincular a operación {op.secuencia} ({op.procesoNombre})
                          </button>
                        ))}
                    </div>
                  )}

                  <details>
                    <summary className="small muted" style={{ cursor: 'pointer' }}>
                      <span className="inline-flex items-center gap-1">
                        <History size={13} aria-hidden="true" />
                        Historial de la revisión ({item.historial.length})
                      </span>
                    </summary>
                    <ol className="small muted" style={{ marginTop: 8, paddingLeft: 18 }}>
                      {item.historial.map((entry, index) => (
                        <li key={index}>
                          <strong>{entry.accion}</strong> · {entry.actorNombre} ·{' '}
                          {`${entry.fecha.slice(0, 10)} ${entry.fecha.slice(11, 16)} UTC`}
                        </li>
                      ))}
                    </ol>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Panel>
  );
}
