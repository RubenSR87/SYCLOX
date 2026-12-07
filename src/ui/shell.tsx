'use client';

import {
  ArrowRightLeft,
  ClipboardList,
  FileText,
  Gauge,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PanelsTopLeft,
  Truck,
  Wrench,
} from 'lucide-react';
import { m } from 'motion/react';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import {
  HANEX_OPERATIONAL_FLOW,
  HANEX_SUPPORT_FLOW,
  type FlowIconKey,
} from '@/modules/flujo/workflow-config';
import { canOpenInternalPage, type InternalPage } from '@/modules/identidad/workspace-access';
import type { SesionPublica } from '@/server/auth/actor';
import { Brand } from './brand';
import { FlowIcon } from './flow-icon';
import { RoleHelpDrawer } from './role-help-drawer';

const modulesLink = {
  href: '/modulos' as InternalPage,
  label: 'Módulos',
  short: 'Módulos',
  iconKey: 'layout-grid' as FlowIconKey,
};
const homeLink = {
  href: '/inicio' as InternalPage,
  label: 'Inicio',
  short: 'Inicio',
  iconKey: 'gauge' as FlowIconKey,
};
const plantLink = {
  href: '/produccion/planta' as InternalPage,
  label: 'Planta',
  short: 'Planta',
  iconKey: 'factory' as FlowIconKey,
};
const qualityLink = {
  href: '/calidad' as InternalPage,
  label: 'Calidad',
  short: 'Calidad',
  iconKey: 'shield' as FlowIconKey,
};
const materialsLink = {
  href: '/materiales' as InternalPage,
  label: 'Materiales',
  short: 'Materiales',
  iconKey: 'package' as FlowIconKey,
};

const portalLinks = [
  { href: '/portal', label: 'Inicio', icon: LayoutDashboard },
  { href: '/portal/solicitudes', label: 'Solicitudes', icon: ClipboardList },
  { href: '/portal/cotizaciones', label: 'Cotizaciones', short: 'Cotizar', icon: FileText },
  { href: '/portal/pedidos', label: 'Pedidos', icon: Truck },
  { href: '/portal/reportes', label: 'Reportes', icon: Wrench },
] as const;

type PortalNavItem = (typeof portalLinks)[number];

interface InternalNavItem {
  href: InternalPage;
  label: string;
  short: string;
  iconKey: FlowIconKey;
  stepBadge?: string;
}

const SIDEBAR_STORAGE_KEY = 'syclox.sidebar.collapsed';
const SIDEBAR_EVENT = 'syclox-sidebar-change';

function subscribeSidebarPreference(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getSidebarCollapsedServerSnapshot(): boolean {
  return false;
}

function isCurrent(pathname: string, href: string) {
  if (href === '/finanzas') {
    if (
      pathname.startsWith('/finanzas/personal') ||
      pathname.startsWith('/finanzas/asistencia') ||
      pathname.startsWith('/finanzas/pagos-personal')
    ) {
      return false;
    }
    return pathname === '/finanzas' || pathname.startsWith('/finanzas/');
  }
  return pathname === href || (href !== '/portal' && pathname.startsWith(href + '/'));
}

function getInitials(nombre: string): string {
  const words = nombre.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'HX';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function WorkspaceShell({
  mode,
  session,
  children,
}: {
  mode: 'internal' | 'portal';
  session?: SesionPublica;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const sidebarCollapsed = useSyncExternalStore(
    subscribeSidebarPreference,
    getSidebarCollapsedSnapshot,
    getSidebarCollapsedServerSnapshot,
  );
  const [signingOut, setSigningOut] = useState(false);

  function toggleSidebar() {
    const next = !sidebarCollapsed;
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      window.dispatchEvent(new Event(SIDEBAR_EVENT));
    } catch {
      // Ignorar almacenamiento bloqueado
    }
  }

  const portal = mode === 'portal';
  const permisos = session?.permisos ?? [];

  const filterInternal = <T extends { href: InternalPage }>(items: readonly T[]) =>
    session ? items.filter(({ href }) => canOpenInternalPage(href, permisos)) : [...items];

  const operationalItems: InternalNavItem[] = filterInternal(
    HANEX_OPERATIONAL_FLOW.map((item, idx) => ({
      href: item.ruta,
      label: item.corto,
      short: item.corto,
      iconKey: item.icono,
      stepBadge: String(idx + 1).padStart(2, '0'),
    })),
  );

  const supportItems: InternalNavItem[] = filterInternal(
    HANEX_SUPPORT_FLOW.map((item) => ({
      href: item.ruta,
      label: item.corto,
      short: item.corto,
      iconKey: item.icono,
    })),
  );

  const allInternalItems: InternalNavItem[] = [modulesLink, ...operationalItems, ...supportItems];

  const home = portal ? '/portal' : '/modulos';
  const label = portal ? 'Portal cliente' : 'Centro de operaciones';
  const current = portal
    ? portalLinks.find((link) => isCurrent(pathname, link.href))
    : allInternalItems.find((link) => isCurrent(pathname, link.href));

  const fastInternal = filterInternal([
    modulesLink,
    homeLink,
    plantLink,
    qualityLink,
    materialsLink,
  ]);
  const menuOpen = openAt === pathname;

  const actorName = session?.usuario.nombre ?? (portal ? 'Cliente autorizado' : 'Personal interno');
  const scopeTag = portal
    ? session?.empresa?.nombre ?? 'Empresa cliente'
    : session?.usuario.nombre ?? 'Sesión activa';
  const initials = session ? getInitials(session.usuario.nombre) : portal ? 'CL' : 'HX';

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch('/api/auth/sign-out', { method: 'POST' });
    } finally {
      setOpenAt(null);
      router.push('/acceso');
      router.refresh();
      setSigningOut(false);
    }
  }

  function renderInternalLink(item: InternalNavItem, compact = false, inSidebar = false) {
    const active = isCurrent(pathname, item.href);
    return (
      <Link
        href={item.href as Route}
        key={item.href}
        className="nav-link"
        data-active={active}
        aria-current={pathname === item.href ? 'page' : undefined}
        title={inSidebar && sidebarCollapsed ? item.label : undefined}
        onClick={() => setOpenAt(null)}
      >
        {inSidebar && active && (
          <m.span
            layoutId="syclox-sidebar-active"
            className="nav-active-pill"
            aria-hidden="true"
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          />
        )}
        <FlowIcon name={item.iconKey} size={20} />
        <span className="nav-link-text">{compact ? item.short : item.label}</span>
        {!compact && item.stepBadge && (
          <span className="mono nav-step-badge">
            {item.stepBadge}
          </span>
        )}
      </Link>
    );
  }

  function renderPortalLink(item: PortalNavItem, compact = false, inSidebar = false) {
    const Icon = item.icon;
    const active = isCurrent(pathname, item.href);
    return (
      <Link
        href={item.href}
        key={item.href}
        className="nav-link"
        data-active={active}
        aria-current={pathname === item.href ? 'page' : undefined}
        title={inSidebar && sidebarCollapsed ? item.label : undefined}
        onClick={() => setOpenAt(null)}
      >
        {inSidebar && active && (
          <m.span
            layoutId="syclox-sidebar-active"
            className="nav-active-pill"
            aria-hidden="true"
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          />
        )}
        <Icon size={20} aria-hidden="true" />
        <span className="nav-link-text">{compact && 'short' in item ? item.short : item.label}</span>
      </Link>
    );
  }

  return (
    <div
      className="app-shell"
      data-collapsed={sidebarCollapsed ? 'true' : undefined}
    >
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <aside className="sidebar">
        <div className="sidebar-head">
          <Brand href={home} />
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Expandir menú' : 'Contraer menú'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen size={17} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={17} aria-hidden="true" />
            )}
          </button>
        </div>
        <nav aria-label={portal ? 'Portal cliente' : 'Navegación interna'}>
          {portal ? (
            portalLinks.map((item) => renderPortalLink(item, false, true))
          ) : (
            <>
              {renderInternalLink(modulesLink, false, true)}
              {operationalItems.length > 0 && (
                <>
                  <div className="sidebar-group-label">Flujo operativo</div>
                  {operationalItems.map((item) => renderInternalLink(item, false, true))}
                </>
              )}
              {supportItems.length > 0 && (
                <>
                  <div className="sidebar-group-label">Gestión y soporte</div>
                  {supportItems.map((item) => renderInternalLink(item, false, true))}
                </>
              )}
            </>
          )}
        </nav>
        <div className="sidebar-foot">
          {!session && (
            <Link
              href={portal ? '/modulos' : '/portal'}
              className="sidebar-link"
              title={sidebarCollapsed ? (portal ? 'Vista interna' : 'Vista del cliente') : undefined}
            >
              <ArrowRightLeft size={17} aria-hidden="true" />
              <span className="sidebar-foot-label">
                {portal ? 'Vista interna' : 'Vista del cliente'}
              </span>
            </Link>
          )}
          <button
            type="button"
            className="sidebar-link"
            style={{ background: 'transparent', border: 0, textAlign: 'left', width: '100%' }}
            onClick={handleSignOut}
            disabled={signingOut}
            title={sidebarCollapsed ? 'Cerrar sesión' : undefined}
          >
            <LogOut size={17} aria-hidden="true" />
            <span className="sidebar-foot-label">
              {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
            </span>
          </button>
        </div>
      </aside>
      <div className="shell-content">
        <header className="topbar">
          <div className="topbar-title">
            <PanelsTopLeft size={16} aria-hidden="true" />
            <span>{label}</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{current?.label ?? 'Inicio'}</strong>
          </div>
          <div className="mobile-brand">
            <Brand href={home} />
          </div>
          <div className="topbar-right">
            <button
              type="button"
              className="topbar-help-button"
              onClick={() => setHelpOpen((prev) => !prev)}
              aria-label="Abrir guía contextual del perfil"
              aria-expanded={helpOpen}
              title="Guía de esta pantalla y permisos (?)"
            >
              <HelpCircle size={17} aria-hidden="true" />
              <span>Guía</span>
            </button>
            <span className="demo-tag">
              <span aria-hidden="true" />
              {scopeTag}
            </span>
            <span className="avatar" title={actorName}>
              {initials}
            </span>
            <button
              type="button"
              className="mobile-menu-button icon-button"
              aria-label="Todas las secciones"
              aria-expanded={menuOpen}
              aria-controls="mobile-sections"
              onClick={() => setOpenAt(menuOpen ? null : pathname)}
            >
              <Menu size={21} aria-hidden="true" />
            </button>
          </div>
        </header>
        {menuOpen && (
          <nav
            id="mobile-sections"
            className="mobile-menu"
            aria-label="Todas las secciones"
            onKeyDown={(event) => {
              if (event.key === 'Escape') setOpenAt(null);
            }}
          >
            {portal
              ? portalLinks.map((item) => renderPortalLink(item))
              : allInternalItems.map((item) => renderInternalLink(item))}
            <button
              type="button"
              className="nav-link"
              style={{ background: 'transparent', border: 0, textAlign: 'left', width: '100%' }}
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <LogOut size={20} aria-hidden="true" />
              <span className="nav-link-text">
                {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
              </span>
            </button>
          </nav>
        )}
        <main className="main-content" id="contenido" tabIndex={-1}>
          <div key={pathname} className="flow-enter">
            {children}
          </div>
        </main>
        <footer className="shell-footer">
          <Gauge size={15} aria-hidden="true" />
          SYCLOX · Plataforma industrial HANEX
        </footer>
      </div>
      <nav className="bottom-nav" aria-label="Navegación rápida">
        {portal
          ? portalLinks.map((item) => renderPortalLink(item, true))
          : fastInternal.map((item) => renderInternalLink(item, true))}
      </nav>
      <RoleHelpDrawer
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onToggle={() => setHelpOpen((prev) => !prev)}
        pathname={pathname}
        mode={mode}
        permisos={permisos}
        actorNombre={actorName}
        empresaNombre={session?.empresa?.nombre}
      />
    </div>
  );
}
