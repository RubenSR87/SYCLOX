'use client';

import { ArrowLeft, ArrowRight, Check, Lock } from 'lucide-react';
import { m } from 'motion/react';
import type { Route } from 'next';
import Link from 'next/link';
import { useId } from 'react';
import type { FlowStepItem } from '@/modules/flujo/workflow-config';
import { FlowIcon } from './flow-icon';

export function FlowStepper({
  eyebrow,
  title,
  steps,
  previous,
  next,
  nextDisabledReason,
  showPrevNext = true,
  compact = false,
}: {
  eyebrow?: string;
  title?: string;
  steps: FlowStepItem[];
  previous?: FlowStepItem | null;
  next?: FlowStepItem | null;
  nextDisabledReason?: string;
  showPrevNext?: boolean;
  compact?: boolean;
}) {
  const uid = useId();
  if (steps.length === 0) return null;

  const currentIndex = Math.max(
    0,
    steps.findIndex((s) => s.status === 'current'),
  );
  const completedCount = steps.filter((s) => s.status === 'completed').length;
  const pct =
    steps.length > 1
      ? Math.round((Math.max(currentIndex, completedCount) / (steps.length - 1)) * 100)
      : 100;

  return (
    <section
      className={`panel flow-stepper${compact ? ' flow-stepper--compact' : ''}`}
      aria-label={title ?? 'Flujo de trabajo'}
    >
      <div className="flow-stepper-head">
        <div className="flow-stepper-title">
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          {title && <h2>{title}</h2>}
        </div>
        <div className="flow-stepper-meta">
          <span className="flow-step-counter mono small">
            Paso {String(currentIndex + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}
          </span>
          {showPrevNext && (previous?.href || next || nextDisabledReason) && (
            <div className="flow-bar-actions-inline">
              {previous?.href && (
                <Link href={previous.href as Route} className="button button--quiet button--compact">
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Anterior: {previous.shortLabel ?? previous.label}</span>
                </Link>
              )}
              {next?.href && !nextDisabledReason ? (
                <Link href={next.href as Route} className="button button--primary button--compact">
                  <span>Siguiente: {next.shortLabel ?? next.label}</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              ) : (
                (next || nextDisabledReason) && (
                  <span className="flow-bar-next-group">
                    {nextDisabledReason && (
                      <span className="small muted">{nextDisabledReason}</span>
                    )}
                    <button
                      type="button"
                      className="button button--secondary button--compact"
                      disabled
                      title={nextDisabledReason}
                    >
                      <span>Siguiente: {next?.shortLabel ?? next?.label ?? 'Continuar'}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </span>
                )
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flow-progress-track" aria-hidden="true">
        <m.div
          className="flow-progress-fill"
          initial={false}
          style={{ transformOrigin: '0% 50%' }}
          animate={{ scaleX: Math.max(0.05, pct / 100) }}
          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        />
      </div>

      <ol className="flow-rail">
        {steps.map((step, index) => {
          const isCurrent = step.status === 'current';
          const isCompleted = step.status === 'completed';
          const lockedReason = step.locked
            ? step.description ?? 'Etapa bloqueada hasta completar el requisito previo.'
            : undefined;
          const nodeContent = (
            <>
              {isCurrent && (
                <m.span
                  layoutId={`flow-active-${uid}`}
                  className="flow-step-highlight"
                  aria-hidden="true"
                  transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                />
              )}
              <span className="flow-step-num" aria-hidden="true">
                {step.locked ? (
                  <Lock size={12} />
                ) : isCompleted ? (
                  <Check size={14} />
                ) : (
                  String(index + 1).padStart(2, '0')
                )}
              </span>
              <span className="flow-step-copy">
                <strong className="flow-step-label">
                  <FlowIcon name={step.icon} size={14} />
                  <span>{step.label}</span>
                </strong>
                {step.description && !compact && (
                  <small className="flow-step-desc">{step.description}</small>
                )}
              </span>
              {step.badge !== undefined && <span className="flow-step-badge">{step.badge}</span>}
            </>
          );

          return (
            <li
              key={step.id}
              className="flow-step"
              data-status={step.status}
              data-locked={step.locked ? 'true' : undefined}
              aria-current={isCurrent ? 'step' : undefined}
              title={lockedReason}
            >
              {step.href && !isCurrent && !step.locked ? (
                <Link href={step.href as Route} className="flow-step-link">
                  {nodeContent}
                </Link>
              ) : (
                <div className="flow-step-link flow-step-link--static">{nodeContent}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
