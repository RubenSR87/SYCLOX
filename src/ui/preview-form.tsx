'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { FlaskConical } from 'lucide-react';

export type PreviewField = {
  name: string;
  label: string;
  kind?: 'text' | 'number' | 'date' | 'email' | 'file' | 'textarea' | 'select';
  initial?: string;
  options?: string[];
  hint?: string;
  required?: boolean;
  min?: number;
  step?: number;
  accept?: string;
};

export function PreviewForm({ fields, action, children }: { fields: PreviewField[]; action: string; children?: ReactNode }) {
  const [submitted, setSubmitted] = useState(false);
  return (
    <form className="preview-form" method="post" onSubmit={(event) => { event.preventDefault(); setSubmitted(true); }} onChange={() => setSubmitted(false)}>
      <div className="form-grid">
        {fields.map(({ name, label, kind = 'text', initial, options, hint, required, min, step, accept }) => {
          const props = { id: name, name, required, 'aria-describedby': hint ? name + '-hint' : undefined };
          return (
            <div key={name} className={'field' + (kind === 'textarea' ? ' field--wide' : '')}>
              <label htmlFor={name}>{label}</label>
              {kind === 'select' ? (
                <select {...props} defaultValue={initial ?? ''}>
                  <option value="">Seleccionar</option>
                  {options?.map((option) => <option key={option}>{option}</option>)}
                </select>
              ) : kind === 'textarea' ? (
                <textarea {...props} defaultValue={initial} rows={4} />
              ) : kind === 'file' ? (
                <input {...props} type="file" accept={accept} />
              ) : (
                <input {...props} type={kind} defaultValue={initial} min={min} step={step} />
              )}
              {hint && <small className="muted" id={name + '-hint'}>{hint}</small>}
            </div>
          );
        })}
      </div>
      {children}
      <div className="actions form-actions">
        <button className="button button--primary" type="submit"><FlaskConical size={17} aria-hidden="true" />{action}</button>
        <small className="muted">Vista previa con datos de ejemplo</small>
      </div>
      <p className="form-feedback" role="status">
        {submitted ? 'Simulación completada. Los datos quedan en esta vista.' : null}
      </p>
    </form>
  );
}
