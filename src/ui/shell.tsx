'use client';

import {
  ArrowRightLeft,
  Boxes,
  ClipboardList,
  Factory,
  FileText,
  Gauge,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  LogOut,
  Menu,
  Package,
  PanelsTopLeft,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { canOpenInternalPage } from '@/modules/identidad/workspace-access';
import type { SesionPublica } from '@/server/auth/actor';
import { Brand } from './brand';

const modulesLink = { href: '/modulos', label: 'Módulos', icon: LayoutGrid } as const;
const homeLink = { href: '/inicio', label: 'Inicio', icon: LayoutDashboard } as const;
const qualityLink = { href: '/calidad', label: 'Calidad', icon: ShieldCheck } as const;
const materialsLink = { href: '/materiales', label: 'Materiales', icon: Package } as const;
const plantLink = { href: '/produccion/planta', label: 'Planta', icon: Factory } as const;

const internalLinks = [
  modulesLink,
  homeLink,
  { href: '/catalogo', label: 'Catálogo', short: 'Piezas', icon: Boxes },
  { href: '/preparacion', label: 'Revisiones técnicas', icon: ClipboardList },
  { href: '/comercial', label: 'Comercial', short: 'Cotizar', icon: FileText },
  { href: '/produccion', label: 'Planeamiento', icon: Factory },
  plantLink,
  { href: '/produccion/recepciones', label: 'Recepción', icon: Truck },
  qualityLink,
  materialsLink,
  { href: '/posventa', label: 'Posventa', icon: Wrench },
  { href: '/administracion', label: 'Administración', icon: ListChecks },
  { href: '/finanzas', label: 'Finanzas', icon: FileText },
] as const;

const portalLinks = [
  { href: '/portal', label: 'Inicio', icon: LayoutDashboard },
  { href: '/portal/solicitudes', label: 'Solicitudes', icon: ClipboardList },
  { href: '/portal/cotizaciones', label: 'Cotizaciones', short: 'Cotizar', icon: FileText },
  { href: '/portal/pedidos', label: 'Pedidos', icon: Truck },
  { href: '/portal/reportes', label: 'Reportes', icon: Wrench },
] as const;

type NavItem = (typeof internalLinks)[number] | (typeof portalLinks)[number] | typeof plantLink;

function isCurrent(pathname: string, href: string) {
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
  const [signingOut, setSigningOut] = useState(false);

  const portal = mode === 'portal';
  const permisos = session?.permisos ?? [];
  const links = portal
    ? portalLinks
    : session
      ? internalLinks.filter(({ href }) => canOpenInternalPage(href, permisos))
      : internalLinks;
  const home = portal ? '/portal' : '/modulos';
  const label = portal ? 'Portal cliente' : 'Centro de operaciones';
  const current = links.find((link) => isCurrent(pathname, link.href));
  const fastLinks = portal
    ? portalLinks
    : session
      ? [modulesLink, homeLink, plantLink, qualityLink, materialsLink].filter(({ href }) =>
          canOpenInternalPage(href, permisos),
        )
      : [modulesLink, homeLink, plantLink, qualityLink, materialsLink];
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

  function navLink(item: NavItem, compact = false) {
    const Icon = item.icon;
    const active = isCurrent(pathname, item.href);
    return (
      <Link
        href={item.href}
        key={item.href}
        className="nav-link"
        data-active={active}
        aria-current={pathname === item.href ? 'page' : undefined}
        onClick={() => setOpenAt(null)}
      >
        <Icon size={20} aria-hidden="true" />
        <span>{compact && 'short' in item ? item.short : item.label}</span>
      </Link>
    );
  }

  return (
    <div className="app-shell">
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <aside className="sidebar">
        <Brand href={home} />
        <nav aria-label={portal ? 'Portal cliente' : 'Navegación interna'}>
          {links.map((item) => navLink(item))}
        </nav>
        <div className="sidebar-foot">
          {!session && (
            <Link href={portal ? '/modulos' : '/portal'} className="sidebar-link">
              <ArrowRightLeft size={17} aria-hidden="true" />
              {portal ? 'Vista interna' : 'Vista del cliente'}
            </Link>
          )}
          <button
            type="button"
            className="sidebar-link"
            style={{ background: 'transparent', border: 0, textAlign: 'left', width: '100%' }}
            onClick={handleSignOut}
            disabled={signingOut}
          >
            <LogOut size={17} aria-hidden="true" />
            {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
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
            {links.map((item) => navLink(item))}
            <button
              type="button"
              className="nav-link"
              style={{ background: 'transparent', border: 0, textAlign: 'left', width: '100%' }}
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <LogOut size={20} aria-hidden="true" />
              {signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}
            </button>
          </nav>
        )}
        <main className="main-content" id="contenido" tabIndex={-1}>
          {children}
        </main>
        <footer className="shell-footer">
          <Gauge size={15} aria-hidden="true" />
          SYCLOX · Plataforma industrial HANEX
        </footer>
      </div>
      <nav className="bottom-nav" aria-label="Navegación rápida">
        {fastLinks.map((item) => navLink(item, true))}
      </nav>
    </div>
  );
}
