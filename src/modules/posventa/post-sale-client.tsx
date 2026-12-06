'use client';

import { FileCheck2, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  EstadoReportePosventa,
  ResultadoEvaluacionPosventa,
} from '@/server/db/types';
import { Callout, Status } from '@/ui/primitives';
import type { EvaluacionPosventaVista } from './post-sale-service';

function evaluationTone(resultado: ResultadoEvaluacionPosventa) {
  switch (resultado) {
    case 'validado':
      return 'good' as const;
    case 'observado':
      return 'warning' as const;
    case 'rechazado':
      return 'danger' as const;
    case 'aclaracion':
      return 'accent' as const;
  }
}

function evaluationLabel(resultado: ResultadoEvaluacionPosventa): string {
  switch (resultado) {
    case 'validado':
      return 'Validado';
    case 'observado':
      return 'Observado';
    case 'rechazado':
      return 'Rechazado';
    case 'aclaracion':
      return 'Solicitar aclaración';
  }
}

export function PostSaleCreateFormClient({
  empresas,
  pedidos,
  componentes,
}: {
  empresas: { id: string; nombre: string }[];
  pedidos: { id: string; referencia: string; empresaId: string }[];
  componentes: { id: string; numeroParte: string; nombre: string }[];
}) {
  const router = useRouter();
  const [fuente, setFuente] = useState<'portal_cliente' | 'correo' | 'campo'>('campo');
  const [empresaId, setEmpresaId] = useState(empresas[0]?.id ?? '');
  const [pedidoId, setPedidoId] = useState('');
  const [componenteId, setComponenteId] = useState('');
  const [fechaReporte, setFechaReporte] = useState(() => new Date().toISOString().slice(0, 10));
  const [horasUso, setHorasUso] = useState('');
  const [observacion, setObservacion] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const pedidosEmpresa = pedidos.filter((p) => !empresaId || p.empresaId === empresaId);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    const parsedHours = horasUso.trim() ? Number(horasUso.trim().replace(',', '.')) : null;
    const formData = new FormData();
    formData.set(
      'datos',
      JSON.stringify({
        fuente,
        fechaReporte,
        observacion: observacion.trim(),
        ...(empresaId ? { empresaId } : {}),
        ...(pedidoId ? { pedidoId } : {}),
        ...(componenteId ? { componenteId } : {}),
        ...(parsedHours !== null ? { horasUso: parsedHours } : {}),
      }),
    );

    for (const file of files) {
      formData.append('archivos', file);
    }

    try {
      const response = await fetch('/api/v1/posventa/reportes', {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: { codigo: string };
      } | null;

      if (!response.ok || !payload?.data) {
        setErrorMessage(payload?.detail ?? 'No se pudo registrar el reporte de posventa.');
        return;
      }

      idempotencyKeyRef.current = null;
      router.push('/posventa/' + encodeURIComponent(payload.data.codigo));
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
          <label htmlFor="post-fuente">Fuente del reporte</label>
          <select
            id="post-fuente"
            value={fuente}
            onChange={(e) => {
              const v = e.target.value;
              setFuente(v === 'correo' ? 'correo' : v === 'portal_cliente' ? 'portal_cliente' : 'campo');
            }}
            required
          >
            <option value="campo">Comunicación de campo</option>
            <option value="correo">Correo electrónico</option>
            <option value="portal_cliente">Portal cliente</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="post-empresa">Empresa cliente (opcional)</label>
          <select
            id="post-empresa"
            value={empresaId}
            onChange={(e) => {
              setEmpresaId(e.target.value);
              setPedidoId('');
            }}
          >
            <option value="">Sin empresa vinculada (pendiente)</option>
            {empresas.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="post-pedido">Pedido vinculado (opcional)</label>
          <select
            id="post-pedido"
            value={pedidoId}
            onChange={(e) => setPedidoId(e.target.value)}
          >
            <option value="">Pendiente de vinculación</option>
            {pedidosEmpresa.map((p) => (
              <option key={p.id} value={p.id}>
                {p.referencia}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="post-componente">Componente vinculado (opcional)</label>
          <select
            id="post-componente"
            value={componenteId}
            onChange={(e) => setComponenteId(e.target.value)}
          >
            <option value="">Pendiente / según pedido</option>
            {componentes.map((comp) => (
              <option key={comp.id} value={comp.id}>
                {comp.numeroParte} · {comp.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="post-fecha">Fecha del registro</label>
          <input
            id="post-fecha"
            type="date"
            value={fechaReporte}
            onChange={(e) => setFechaReporte(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="post-horas">Horas de uso (opcional)</label>
          <input
            id="post-horas"
            type="number"
            min="0"
            step="any"
            placeholder="Deja en blanco si no se conocen"
            value={horasUso}
            onChange={(e) => setHorasUso(e.target.value)}
          />
        </div>

        <div className="field field--full">
          <label htmlFor="post-evidencia">Evidencia (opcional)</label>
          <input
            id="post-evidencia"
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
          <span className="small muted">PDF, PNG o JPEG · máximo 5 archivos (10 MiB c/u).</span>
        </div>

        <div className="field field--full">
          <label htmlFor="post-observacion">Observaciones de campo</label>
          <textarea
            id="post-observacion"
            rows={4}
            required
            placeholder="Registra la comunicación textual recibida y el contexto técnico..."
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

export function PostSaleEvaluationClient({
  reporteId,
  initialEstado,
  initialVersion,
  initialEvaluaciones,
  canEvaluate,
}: {
  reporteId: string;
  initialEstado: EstadoReportePosventa;
  initialVersion: number;
  initialEvaluaciones: EvaluacionPosventaVista[];
  canEvaluate: boolean;
}) {
  const router = useRouter();
  const [evaluaciones, setEvaluaciones] = useState<EvaluacionPosventaVista[]>(initialEvaluaciones);
  const [version, setVersion] = useState(initialVersion);
  const [estadoReporte, setEstadoReporte] = useState<EstadoReportePosventa>(initialEstado);
  const [resultado, setResultado] = useState<ResultadoEvaluacionPosventa>('validado');
  const [conclusion, setConclusion] = useState('');
  const [recomendacion, setRecomendacion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEvaluate || submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    setFeedback(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    try {
      const response = await fetch(
        `/api/v1/posventa/reportes/${encodeURIComponent(reporteId)}/evaluaciones`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKeyRef.current,
          },
          body: JSON.stringify({
            resultado,
            conclusion: conclusion.trim(),
            ...(resultado === 'validado' && recomendacion.trim()
              ? { recomendacion: recomendacion.trim() }
              : {}),
            versionEsperada: version,
          }),
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        detail?: string;
        data?: {
          evaluacion: EvaluacionPosventaVista;
          estadoReporte: EstadoReportePosventa;
          version: number;
        };
      } | null;

      if (!response.ok || !payload?.data) {
        setErrorMessage(payload?.detail ?? 'No se pudo registrar la evaluación técnica.');
        return;
      }

      idempotencyKeyRef.current = null;
      setEvaluaciones((prev) => [payload.data!.evaluacion, ...prev]);
      setEstadoReporte(payload.data.estadoReporte);
      setVersion(payload.data.version);
      setConclusion('');
      setRecomendacion('');
      setFeedback(
        `Evaluación "${evaluationLabel(payload.data.evaluacion.resultado)}" registrada (v${payload.data.version}).`,
      );
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al guardar la evaluación.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="stack">
      {canEvaluate ? (
        <form
          className="stack"
          method="post"
          onSubmit={handleSubmit}
          onChange={() => {
            idempotencyKeyRef.current = null;
            setErrorMessage(null);
            setFeedback(null);
          }}
        >
          <div className="form-grid">
            <div className="field">
              <label htmlFor="eval-resultado">Resultado de evaluación</label>
              <select
                id="eval-resultado"
                value={resultado}
                onChange={(e) => {
                  const next = e.target.value as ResultadoEvaluacionPosventa;
                  setResultado(next);
                  if (next !== 'validado') setRecomendacion('');
                }}
                required
              >
                <option value="validado">Validado</option>
                <option value="observado">Observado</option>
                <option value="rechazado">Rechazado</option>
                <option value="aclaracion">Solicitar aclaración (mantiene pendiente)</option>
              </select>
            </div>
            <div className="field">
              <label>Versión vigente del reporte</label>
              <div className="small muted" style={{ paddingTop: 8 }}>
                Estado actual: <strong className="code">{estadoReporte}</strong> · v{version}
              </div>
            </div>
            <div className="field field--full">
              <label htmlFor="eval-conclusion">Conclusión y motivo</label>
              <textarea
                id="eval-conclusion"
                rows={3}
                required
                placeholder="Resume el hallazgo técnico y la decisión tomada..."
                value={conclusion}
                onChange={(e) => setConclusion(e.target.value)}
              />
            </div>
            {resultado === 'validado' && (
              <div className="field field--full">
                <label htmlFor="eval-recomendacion">Recomendación técnica (opcional)</label>
                <textarea
                  id="eval-recomendacion"
                  rows={2}
                  placeholder="Acción correctiva o ajuste sugerido para futuras órdenes..."
                  value={recomendacion}
                  onChange={(e) => setRecomendacion(e.target.value)}
                />
              </div>
            )}
          </div>

          {errorMessage && (
            <p className="form-feedback form-feedback--error" role="alert">
              {errorMessage}
            </p>
          )}
          {feedback && (
            <Callout title="Evaluación registrada" tone="good">
              {feedback}
            </Callout>
          )}

          <div className="actions">
            <button className="button button--primary" type="submit" disabled={submitting}>
              <FileCheck2 size={16} aria-hidden="true" />
              {submitting ? 'Guardando evaluación...' : 'Guardar evaluación'}
            </button>
          </div>
        </form>
      ) : (
        <Callout title="Solo lectura" tone="neutral">
          Tu perfil puede consultar las evaluaciones de posventa, pero no emitir un dictamen técnico.
        </Callout>
      )}

      <div className="stack">
        <strong className="small">Historial de evaluaciones ({evaluaciones.length})</strong>
        {evaluaciones.length === 0 ? (
          <p className="small muted">Aún no se han registrado evaluaciones técnicas para este reporte.</p>
        ) : (
          <ul className="records">
            {evaluaciones.map((ev) => (
              <li key={ev.id}>
                <div className="record-copy">
                  <strong>
                    {ev.especialistaNombre} · <span className="code">{ev.evaluadaEn.slice(0, 10)}</span>
                  </strong>
                  <p>{ev.conclusion}</p>
                  {ev.recomendacion && (
                    <p className="small muted">Recomendación: {ev.recomendacion}</p>
                  )}
                </div>
                <div className="record-actions">
                  <Status tone={evaluationTone(ev.resultado)}>{evaluationLabel(ev.resultado)}</Status>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
