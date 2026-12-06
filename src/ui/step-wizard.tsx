'use client';

import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';

export interface WizardStep {
  id: string;
  title: string;
  subtitle?: string;
  validate?: () => string | null;
  content: ReactNode;
}

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 22 : -22,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction > 0 ? -18 : 18,
    opacity: 0,
  }),
};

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
  const [[stepIndex, direction], setStepState] = useState<[number, number]>([0, 1]);
  const [stepError, setStepError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;
  const pct = steps.length > 1 ? Math.round((safeIndex / (steps.length - 1)) * 100) : 100;

  function triggerValidationError(indexToFocus: number, message: string) {
    if (indexToFocus !== safeIndex) {
      setStepState([indexToFocus, indexToFocus >= safeIndex ? 1 : -1]);
    }
    setStepError(message);
    setShakeKey((prev) => prev + 1);
  }

  function goToStep(targetIndex: number) {
    if (targetIndex < 0 || targetIndex >= steps.length || targetIndex === safeIndex) return;
    if (targetIndex > safeIndex) {
      for (let i = safeIndex; i < targetIndex; i += 1) {
        const msg = steps[i].validate?.();
        if (msg) {
          triggerValidationError(i, msg);
          return;
        }
      }
    }
    setStepError(null);
    setStepState([targetIndex, targetIndex > safeIndex ? 1 : -1]);
  }

  function handleNext(event?: MouseEvent<HTMLButtonElement>) {
    event?.preventDefault();
    event?.stopPropagation();
    const msg = currentStep?.validate?.();
    if (msg) {
      triggerValidationError(safeIndex, msg);
      return;
    }
    setStepError(null);
    setStepState(([prev]) => [Math.min(steps.length - 1, prev + 1), 1]);
  }

  function handlePrev() {
    setStepError(null);
    setStepState(([prev]) => [Math.max(0, prev - 1), -1]);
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
          <m.div
            className="flow-progress-fill"
            initial={false}
            style={{ transformOrigin: '0% 50%' }}
            animate={{ scaleX: Math.max(0.06, pct / 100) }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          />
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
                    {status === 'completed' ? (
                      <m.span
                        initial={{ scale: 0.7, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
                        style={{ display: 'inline-flex' }}
                      >
                        <Check size={14} />
                      </m.span>
                    ) : (
                      String(idx + 1).padStart(2, '0')
                    )}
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

      <m.div
        key={`shake-${shakeKey}`}
        className="wizard-stage-frame"
        animate={shakeKey > 0 ? { x: [0, -6, 6, -4, 4, 0] } : undefined}
        transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
      >
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <m.div
            key={currentStep?.id}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="wizard-stage"
          >
            {currentStep?.content}
          </m.div>
        </AnimatePresence>
      </m.div>

      {combinedError && (
        <p className="access-error" role="alert" aria-live="polite">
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
