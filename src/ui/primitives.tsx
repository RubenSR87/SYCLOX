import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight, Inbox } from 'lucide-react';

export type Tone = 'neutral' | 'accent' | 'good' | 'warning' | 'danger';

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: 'primary' | 'secondary' | 'dark' | 'quiet';
  icon?: LucideIcon;
};

export function ButtonLink({ children, className, variant = 'secondary', icon: Icon, ...props }: ButtonLinkProps) {
  return (
    <Link className={['button', 'button--' + variant, className].filter(Boolean).join(' ')} {...props}>
      {Icon && <Icon size={17} aria-hidden="true" />}
      {children}
    </Link>
  );
}

export function Status({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={'status status--' + tone}>{children}</span>;
}

export function Progress({ value, label, tone = 'accent' }: { value: number; label: string; tone?: Tone }) {
  return <progress className={'progress progress--' + tone} value={value} max={100} aria-label={label} />;
}

export function PageHeading({ title, description, eyebrow, children }: {
  title: string;
  description?: string;
  eyebrow?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div className="heading-copy">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="muted heading-description">{description}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}

export function Panel({ title, icon: Icon, tools, className, children }: {
  title: string;
  icon?: LucideIcon;
  tools?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={['panel', className].filter(Boolean).join(' ')}>
      <div className="panel-heading">
        <h2>{Icon && <Icon size={17} aria-hidden="true" />}{title}</h2>
        {tools}
      </div>
      {children}
    </section>
  );
}

export function Callout({ title, tone = 'warning', icon: Icon, children }: {
  title: string;
  tone?: Tone;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <div className={'callout callout--' + tone}>
      {Icon && <Icon size={19} aria-hidden="true" />}
      <div><strong>{title}</strong><div className="callout-copy">{children}</div></div>
    </div>
  );
}

export function DataCells({ items }: { items: readonly { label: string; value: ReactNode; note?: string }[] }) {
  return (
    <dl className="data-grid">
      {items.map(({ label, value, note }) => (
        <div className="data-cell" key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          {note && <dd className="data-note">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state">
      <Inbox size={24} aria-hidden="true" />
      <strong>{title}</strong>
      <div className="empty-state-copy">{children}</div>
    </div>
  );
}

export function RowLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} className="row-link" aria-label={label}><ArrowRight size={19} aria-hidden="true" /></Link>;
}
