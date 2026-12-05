'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

export function CommercialRequestForm({ companies }: { companies: { id: string; nombre: string }[] }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [attempt, setAttempt] = useState<{ payload: string; key: string }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const payload = JSON.stringify(Object.fromEntries(fields));
    const current = attempt?.payload === payload ? attempt : { payload, key: crypto.randomUUID() };
    setAttempt(current);
    setSaving(true);
    try {
      const response = await fetch('/api/v1/comercial/solicitudes', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': current.key },
        body: payload,
      });
      const result = await response.json();
      setFeedback(response.ok ? `Solicitud registrada: ${result.data.codigo}` : (result.detail ?? 'No se registró la solicitud.'));
      if (response.ok) {
        setAttempt(undefined);
        form.reset();
        router.refresh();
      }
    } catch {
      setFeedback('No se pudo confirmar el registro. Puedes reintentar.');
    } finally {
      setSaving(false);
    }
  }

  return <form className="stack" onSubmit={submit}>
    <label>Empresa <select name="empresaId" required>
      {companies.map((company) => <option key={company.id} value={company.id}>{company.nombre}</option>)}
    </select></label>
    <label>Referencia <input name="referencia" required /></label>
    <label>Descripción <textarea name="descripcion" required /></label>
    <label>Cantidad <input type="number" name="cantidad" min={1} required /></label>
    <button className="button button--primary" disabled={saving || companies.length === 0}>Registrar solicitud</button>
    <p role="status">{feedback}</p>
  </form>;
}
