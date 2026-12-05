import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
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
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          {title && <h2>{title}</h2>}
        </div>
        <span className="mono muted small">
          Paso {String(currentIndex + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')}
        </span>
      </div>

      <div className="flow-progress-track" aria-hidden="true">
        <div className="flow-progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <ol className="flow-rail">
        {steps.map((step, index) => {
          const isCurrent = step.status === 'current';
          const isCompleted = step.status === 'completed';
          const nodeContent = (
            <>
              <span className="flow-step-num" aria-hidden="true">
                {isCompleted ? <Check size={14} /> : String(index + 1).padStart(2, '0')}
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

      {showPrevNext && (previous?.href || next || nextDisabledReason) && (
        <div className="flow-bar-actions">
          <div>
            {previous?.href && (
              <Link href={previous.href as Route} className="button button--quiet">
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Anterior: {previous.shortLabel ?? previous.label}</span>
              </Link>
            )}
          </div>
          <div className="flow-bar-next-group">
            {next?.href && !nextDisabledReason ? (
              <Link href={next.href as Route} className="button button--primary">
                <span>Siguiente: {next.shortLabel ?? next.label}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : (
              (next || nextDisabledReason) && (
                <>
                  {nextDisabledReason && <span className="small muted">{nextDisabledReason}</span>}
                  <button type="button" className="button button--secondary" disabled>
                    <span>Siguiente: {next?.shortLabel ?? next?.label ?? 'Continuar'}</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </>
              )
            )}
          </div>
        </div>
      )}
    </section>
  );
}
