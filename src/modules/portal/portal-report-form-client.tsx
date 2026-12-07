'use client';

import { Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

export interface PortalReportOrderOption {
  id: string;
  referencia: string;
  estado: string;
  entregas: {
    id: string;
    componenteId: string;
    numeroParte: string;
    referencia: string;
  }[];
}

export function PortalReportFormClient({
  pedidos,
}: {
  pedidos: PortalReportOrderOption[];
}) {
  const router = useRouter();
  const [pedidoId, setPedidoId] = useState(pedidos[0]?.id ?? '');
  const selectedOrder = pedidos.find((p) => p.id === pedidoId) ?? pedidos[0];
  const [entregaId, setEntregaId] = useState(selectedOrder?.entregas[0]?.id ?? '');
  const [tipo, setTipo] = useState<'incidencia' | 'encuesta'>('incidencia');
  const [valoracion, setValoracion] = useState('');
  const [horasUso, setHorasUso] = useState('');
  const [observacion, setObservacion] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  function handlePedidoChange(nextPedidoId: string) {
    setPedidoId(nextPedidoId);
    const nextOrder = pedidos.find((p) => p.id === nextPedidoId);
    setEntregaId(nextOrder?.entregas[0]?.id ?? '');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    const parsedHours = horasUso.trim() ? Number(horasUso.trim().replace(',', '.')) : null;
    const parsedRating = valoracion.trim() ? Number(valoracion.trim()) : null;

    const formData = new FormData();
    formData.set(
      'datos',
      JSON.stringify({
        pedidoId,
        ...(entregaId ? { entregaId } : {}),
        tipo,
        ...(parsedRating !== null ? { valoracion: parsedRating } : {}),
        ...(parsedHours !== null ? { horasUso: parsedHours } : {}),
        observacion: observacion.trim(),
      }),
    );

    for (const file of files) {
      formData.append('archivos', file);
    }

    try {
      const response = await fetch('/api/v1/portal/reportes', {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: { id: string; codigo: string };
      } | null;

      if (!response.ok || !payload?.data) {
        setErrorMessage(payload?.detail ?? 'No se pudo registrar el reporte.');
        return;
      }

      idempotencyKeyRef.current = null;
      router.push('/portal/reportes/' + encodeURIComponent(payload.data.codigo));
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al registrar el reporte.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className="stack"
      method="post"
      onSubmit={handleSubmit}
      onChange={() => {
        idempotencyKeyRef.current = null;
        setErrorMessage(null);
      }}
    >
      <div className="form-grid">
        <div className="field">
          <label htmlFor="rep-pedido">Pedido de tu empresa</label>
          <select
            id="rep-pedido"
            value={pedidoId}
            onChange={(e) => handlePedidoChange(e.target.value)}
            required
          >
            {pedidos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.referencia} ({p.estado.replace('_', ' ')})
              </option>
            ))}
          </select>
        </div>

        {selectedOrder && selectedOrder.entregas.length > 0 && (
          <div className="field">
            <label htmlFor="rep-entrega">Entrega vinculada (opcional)</label>
            <select
              id="rep-entrega"
              value={entregaId}
              onChange={(e) => setEntregaId(e.target.value)}
            >
              {selectedOrder.entregas.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.referencia} · {ent.numeroParte}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label htmlFor="rep-tipo">Tipo de registro</label>
          <select
            id="rep-tipo"
            value={tipo}
            onChange={(e) => {
              const nextTipo = e.target.value === 'encuesta' ? 'encuesta' : 'incidencia';
              setTipo(nextTipo);
              if (nextTipo === 'encuesta' && !valoracion) {
                setValoracion('5');
              }
            }}
            required
          >
            <option value="incidencia">Incidencia o falla reportada</option>
            <option value="encuesta">Encuesta de satisfacción</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="rep-valoracion">
            Valoración de 1 a 5 {tipo === 'encuesta' ? '(obligatoria)' : '(opcional)'}
          </label>
          <select
            id="rep-valoracion"
            value={valoracion}
            onChange={(e) => setValoracion(e.target.value)}
            required={tipo === 'encuesta'}
          >
            <option value="">Sin valoración</option>
            <option value="5">5 · Excelente</option>
            <option value="4">4 · Bueno</option>
            <option value="3">3 · Regular</option>
            <option value="2">2 · Con observaciones</option>
            <option value="1">1 · Deficiente</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="rep-horas">Horas de uso (opcional)</label>
          <input
            id="rep-horas"
            type="number"
            min="0"
            step="any"
            placeholder="Ej. 240"
            value={horasUso}
            onChange={(e) => setHorasUso(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="rep-foto">Foto o evidencia (opcional)</label>
          <input
            id="rep-foto"
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.pdf"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
          <span className="small muted">PNG, JPEG o PDF · máximo 5 archivos (10 MiB c/u).</span>
        </div>

        <div className="field field--full">
          <label htmlFor="rep-observacion">
            Describe lo observado {tipo === 'incidencia' ? '(obligatorio)' : '(opcional)'}
          </label>
          <textarea
            id="rep-observacion"
            rows={4}
            required={tipo === 'incidencia'}
            placeholder="Detalla síntomas, desgaste, número de parte o condiciones de operación..."
            value={observacion}
            onChange={(e) => setObservacion(e.target.value)}
          />
        </div>
      </div>

      {errorMessage && (
        <p className="form-feedback form-feedback--error" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="actions">
        <button className="button button--primary" type="submit" disabled={submitting}>
          <Send size={16} aria-hidden="true" />
          {submitting ? 'Registrando reporte...' : 'Registrar reporte'}
        </button>
      </div>
    </form>
  );
}
