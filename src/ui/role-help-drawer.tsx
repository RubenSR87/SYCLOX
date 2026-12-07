'use client';

import {
  Compass,
  Eye,
  HelpCircle,
  Keyboard,
  Layers,
  X,
} from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import type { Route } from 'next';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { resolveRoleHelpContext } from '@/modules/flujo/role-help-config';
import { FlowIcon } from './flow-icon';

type HelpTab = 'screen' | 'flow' | 'glossary';

export function RoleHelpDrawer({
  open,
  onClose,
  onToggle,
  pathname,
  mode,
  permisos,
  actorNombre,
  empresaNombre,
}: {
  open: boolean;
  onClose: () => void;
  onToggle: () => void;
  pathname: string;
  mode: 'internal' | 'portal';
  permisos: readonly string[];
  actorNombre: string;
  empresaNombre?: string | null;
}) {
  const [tab, setTab] = useState<HelpTab>('screen');

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (event.key === 'Escape' && open) {
        event.preventDefault();
        onClose();
        return;
      }

      if (
        event.key === '?' &&
        !inEditable &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault();
        onToggle();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, onToggle]);

  const context = resolveRoleHelpContext({
    pathname,
    mode,
    permisos,
    actorNombre,
    empresaNombre,
  });

  return (
    <AnimatePresence>
      {open && (
        <div
          className="help-drawer-layer"
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-drawer-title"
        >
          <m.div
            className="help-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            onClick={onClose}
            aria-hidden="true"
          />
          <m.aside
            className="help-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
          >
            <header className="help-drawer-head">
              <div>
                <span className="eyebrow">Guía del perfil · {context.perfilTitulo}</span>
                <h2 id="help-drawer-title">{context.rutaTitulo}</h2>
                <p className="small muted">{context.alcanceTexto}</p>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Cerrar guía"
                onClick={onClose}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <div className="help-drawer-tabs" role="tablist" aria-label="Secciones de ayuda">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'screen'}
                className="help-drawer-tab"
                data-active={tab === 'screen'}
                onClick={() => setTab('screen')}
              >
                <HelpCircle size={14} aria-hidden="true" />
                <span>Esta pantalla</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'flow'}
                className="help-drawer-tab"
                data-active={tab === 'flow'}
                onClick={() => setTab('flow')}
              >
                <Compass size={14} aria-hidden="true" />
                <span>Tu recorrido</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'glossary'}
                className="help-drawer-tab"
                data-active={tab === 'glossary'}
                onClick={() => setTab('glossary')}
              >
                <Layers size={14} aria-hidden="true" />
                <span>Estados</span>
              </button>
            </div>

            <div className="help-drawer-body">
              {tab === 'screen' && (
                <div className="stack">
                  {context.modoSoloLectura && (
                    <div className="callout callout--accent">
                      <Eye size={17} aria-hidden="true" />
                      <div>
                        <strong>Modo supervisión / solo lectura</strong>
                        <div className="callout-copy">
                          {context.notaSoloLectura ??
                            'Esta vista te permite auditar información y trazabilidad sin modificar registros operativos.'}
                        </div>
                      </div>
                    </div>
                  )}

                  <section className="help-card">
                    <h3>Qué haces en este paso</h3>
                    <p>{context.queHacesAqui}</p>
                  </section>

                  <section className="help-card">
                    <h3>Puntos clave para tu rol</h3>
                    <ul className="help-list">
                      {context.camposClave.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </section>

                  <section className="help-card">
                    <h3>Siguiente entrega en el flujo</h3>
                    <p>{context.siguientePaso}</p>
                  </section>
                </div>
              )}

              {tab === 'flow' && (
                <div className="stack">
                  <p className="small muted">
                    Módulos habilitados exclusivamente para tu cuenta y nivel de acceso:
                  </p>
                  <ul className="help-route-list">
                    {context.tuRecorrido.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={item.href as Route}
                          className="help-route-link"
                          data-active={item.active}
                          onClick={onClose}
                        >
                          <span className="help-route-icon" aria-hidden="true">
                            <FlowIcon name={item.icono} size={17} />
                          </span>
                          <span className="help-route-copy">
                            <strong>
                              {item.paso ? `${item.paso} · ` : ''}
                              {item.nombre}
                            </strong>
                            <small>{item.descripcion}</small>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {tab === 'glossary' && (
                <div className="stack">
                  <section className="help-card">
                    <h3>Significado de estados frecuentes</h3>
                    <ul className="help-glossary-list">
                      {context.estados.map((item) => (
                        <li key={item.etiqueta}>
                          <span className={`status status--${item.tono ?? 'neutral'}`}>
                            {item.etiqueta}
                          </span>
                          <p className="small muted">{item.significado}</p>
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section className="help-card">
                    <h3>
                      <Keyboard size={14} aria-hidden="true" style={{ display: 'inline', marginRight: 6 }} />
                      Atajos de teclado
                    </h3>
                    <ul className="help-shortcut-list">
                      {context.atajos.map((shortcut) => (
                        <li key={shortcut.tecla}>
                          <kbd>{shortcut.tecla}</kbd>
                          <span className="small muted">{shortcut.accion}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              )}
            </div>
          </m.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
