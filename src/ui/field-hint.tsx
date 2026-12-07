'use client';

import { HelpCircle } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { useEffect, useId, useRef, useState } from 'react';

export function FieldHint({
  text,
  label = 'Más información sobre este campo',
}: {
  text: string;
  label?: string;
}) {
  const [hoverOpen, setHoverOpen] = useState(false);
  const [clickOpen, setClickOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const tooltipId = useId();
  const isOpen = clickOpen || hoverOpen;

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setClickOpen(false);
        setHoverOpen(false);
      }
    }
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setClickOpen(false);
        setHoverOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen]);

  return (
    <span
      ref={rootRef}
      className="field-hint"
      onMouseEnter={() => setHoverOpen(true)}
      onMouseLeave={() => setHoverOpen(false)}
    >
      <button
        type="button"
        className="field-hint-trigger"
        aria-label={label}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        onFocus={() => setHoverOpen(true)}
        onBlur={() => setHoverOpen(false)}
        onClick={(event) => {
          event.preventDefault();
          setClickOpen((prev) => !prev);
        }}
      >
        <HelpCircle size={14} aria-hidden="true" />
      </button>
      <AnimatePresence>
        {isOpen && (
          <m.span
            id={tooltipId}
            role="tooltip"
            className="field-hint-popover"
            initial={{ opacity: 0, y: 4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.97 }}
            transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
          >
            {text}
          </m.span>
        )}
      </AnimatePresence>
    </span>
  );
}

export function LabelWithHint({
  htmlFor,
  label,
  hint,
}: {
  htmlFor?: string;
  label: string;
  hint: string;
}) {
  return (
    <span className="field-label-row">
      <label htmlFor={htmlFor}>{label}</label>
      <FieldHint text={hint} label={`Ayuda sobre ${label}`} />
    </span>
  );
}
