'use client';

import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';

export interface WizardStep {
  id: string;
  title: string;
  subtitle?: string;
  validate?: () => string | null;
  content: ReactNode;
}

export function StepWizard({
  steps,
  submitLabel,
  submittingLabel,
  submitting = false,
  errorMessage,
  submitIcon,
}: {
  steps: WizardStep[];
  submitLabel: string;
  submittingLabel: string;
  submitting?: boolean;
  errorMessage?: string | null;
  submitIcon?: ReactNode;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);

  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;
  const pct = steps.length > 1 ? Math.round((safeIndex / (steps.length - 1)) * 100) : 100;

  function goToStep(targetIndex: number) {
    if (targetIndex < 0 || targetIndex >= steps.length) return;
    if (targetIndex > safeIndex) {
      for (let i = safeIndex; i < targetIndex; i += 1) {
        const msg = steps[i].validate?.();
        if (msg) {
          setStepIndex(i);
          setStepError(msg);
          return;
        }
      }
    }
    setStepError(null);
    setStepIndex(targetIndex);
  }

  function handleNext(event?: MouseEvent<HTMLButtonElement>) {
    event?.preventDefault();
    event?.stopPropagation();
    const msg = currentStep?.validate?.();
    if (msg) {
      setStepError(msg);
      return;
    }
    setStepError(null);
    setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
  }

  function handlePrev() {
    setStepError(null);
    setStepIndex((prev) => Math.max(0, prev - 1));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.key === 'Enter' &&
      !isLast &&
      event.target instanceof HTMLElement &&
      event.target.tagName !== 'TEXTAREA' &&
      event.target.tagName !== 'BUTTON'
    ) {
      event.preventDefault();
      handleNext();
    }
  }

  const combinedError = stepError ?? errorMessage;

  return (
    <div className="stack wizard-root" onKeyDown={handleKeyDown}>
      <div className="wizard-header">
        <div className="flow-progress-track" aria-hidden="true">
          <div className="flow-progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <ol className="wizard-tabs">
          {steps.map((step, idx) => {
            const status =
              idx < safeIndex ? 'completed' : idx === safeIndex ? 'current' : 'upcoming';
            const canJump = idx <= safeIndex;
            return (
              <li key={step.id} className="wizard-tab" data-status={status}>
                <button
                  type="button"
                  className="wizard-tab-btn"
                  disabled={!canJump && idx > safeIndex + 1}
                  onClick={() => goToStep(idx)}
                  aria-current={idx === safeIndex ? 'step' : undefined}
                >
                  <span className="flow-step-num" aria-hidden="true">
                    {status === 'completed' ? <Check size={14} /> : String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>
                    <strong>{step.title}</strong>
                    {step.subtitle && <small>{step.subtitle}</small>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div key={currentStep?.id} className="wizard-stage">
        {currentStep?.content}
      </div>

      {combinedError && (
        <p className="access-error" role="alert">
          {combinedError}
        </p>
      )}

      <div className="actions form-actions wizard-footer">
        {!isFirst ? (
          <button
            type="button"
            className="button button--secondary"
            disabled={submitting}
            onClick={handlePrev}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Anterior
          </button>
        ) : (
          <span className="small muted">
            Paso 1 de {steps.length} · Completa y avanza
          </span>
        )}

        {!isLast ? (
          <button
            key="wizard-next"
            type="button"
            className="button button--primary"
            onClick={handleNext}
          >
            <span>Siguiente</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        ) : (
          <button
            key="wizard-submit"
            className="button button--primary"
            type="submit"
            disabled={submitting}
          >
            {submitIcon}
            {submitting ? submittingLabel : submitLabel}
          </button>
        )}
      </div>
    </div>
  );
}
