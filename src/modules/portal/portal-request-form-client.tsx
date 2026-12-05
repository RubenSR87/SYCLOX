'use client';

import { useRouter } from 'next/navigation';
import { Send } from 'lucide-react';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { DataCells } from '@/ui/primitives';
import { StepWizard } from '@/ui/step-wizard';

export function PortalRequestFormClient({ defaultEmail }: { defaultEmail?: string }) {
  const router = useRouter();
  const [referencia, setReferencia] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [email, setEmail] = useState(defaultEmail ?? '');
  const [telefono, setTelefono] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }

    const formData = new FormData();
    formData.set(
      'datos',
      JSON.stringify({
        descripcion: descripcion.trim(),
        cantidad: Number(cantidad),
        referencia: referencia.trim() || undefined,
        contacto: {
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(telefono.trim() ? { telefono: telefono.trim() } : {}),
        },
      }),
    );

    for (const file of files) {
      formData.append('archivos', file);
    }

    try {
      const response = await fetch('/api/v1/portal/solicitudes', {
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
        // Conservar todos los campos del formulario si falla un archivo o validación
        setErrorMessage(payload?.detail ?? 'No se pudo enviar la solicitud.');
        return;
      }

      idempotencyKeyRef.current = null;
      router.push('/portal/solicitudes/' + payload.data.id);
      router.refresh();
    } catch {
      setErrorMessage('Error de conexión al enviar la solicitud.');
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
      <StepWizard
        submitLabel="Enviar solicitud"
        submittingLabel="Enviando solicitud..."
        submitting={submitting}
        errorMessage={errorMessage}
        submitIcon={<Send size={17} aria-hidden="true" />}
        steps={[
          {
            id: 'pieza',
            title: 'Requerimiento',
            subtitle: 'Pieza y cantidad',
            validate: () => {
              if (!Number.isFinite(Number(cantidad)) || Number(cantidad) < 1) {
                return 'Ingresa una cantidad válida mayor o igual a 1.';
              }
              if (!descripcion.trim()) {
                return 'Describe el componente o requisitos técnicos antes de continuar.';
              }
              return null;
            },
            content: (
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="sol-referencia">Referencia o pieza</label>
                  <input
                    id="sol-referencia"
                    value={referencia}
                    placeholder="Ej. REQ-2026-01 o NP-DEMO-01"
                    onChange={(e) => setReferencia(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="sol-cantidad">Cantidad</label>
                  <input
                    id="sol-cantidad"
                    type="number"
                    min={1}
                    required
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                  />
                </div>
                <div className="field field--wide">
                  <label htmlFor="sol-detalle">Descripción y requisitos</label>
                  <textarea
                    id="sol-detalle"
                    rows={4}
                    required
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'contacto',
            title: 'Planos y contacto',
            subtitle: 'Adjuntos y canal',
            validate: () => {
              if (email.trim() && !email.includes('@')) {
                return 'Ingresa un correo de contacto válido.';
              }
              return null;
            },
            content: (
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="sol-contacto">Correo de contacto</label>
                  <input
                    id="sol-contacto"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="sol-telefono">Teléfono (opcional)</label>
                  <input
                    id="sol-telefono"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                  />
                </div>
                <div className="field field--wide">
                  <label htmlFor="sol-adjunto">
                    Planos o especificaciones (PDF, PNG, JPEG · máx. 5)
                  </label>
                  <input
                    id="sol-adjunto"
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                  />
                  {files.length > 0 && (
                    <small className="muted">
                      {files.length} archivo(s) listo(s): {files.map((f) => f.name).join(', ')}
                    </small>
                  )}
                </div>
              </div>
            ),
          },
          {
            id: 'confirmar',
            title: 'Confirmación',
            subtitle: 'Revisar y enviar',
            content: (
              <div className="stack">
                <DataCells
                  items={[
                    { label: 'Referencia', value: referencia.trim() || 'Sin referencia' },
                    { label: 'Cantidad', value: `${cantidad} uds.` },
                    { label: 'Contacto', value: email.trim() || telefono.trim() || 'No indicado' },
                    {
                      label: 'Adjuntos',
                      value: files.length ? `${files.length} archivo(s)` : 'Sin archivos',
                    },
                  ]}
                />
                <p className="small muted">{descripcion.trim()}</p>
              </div>
            ),
          },
        ]}
      />
    </form>
  );
}
