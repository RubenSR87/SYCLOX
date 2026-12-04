'use client';

import {
  ArrowRightLeft, Boxes, ClipboardList, Factory, FileText, Gauge, LayoutDashboard, LayoutGrid, ListChecks,
  LogOut, Menu, Package, PanelsTopLeft, ShieldCheck, Truck, Wrench,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { ReactNode } from 'react';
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
  { href: '/comercial', label: 'Comercial', short: 'Cotizar', icon: FileText },
  { href: '/produccion', label: 'Producción', short: 'Planta', icon: Factory },
  qualityLink,
  materialsLink,
  { href: '/posventa', label: 'Posventa', icon: Wrench },
  { href: '/administracion', label: 'Administración', icon: ListChecks },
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

export function WorkspaceShell({ mode, children }: { mode: 'internal' | 'portal'; children: ReactNode }) {
  const pathname = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const portal = mode === 'portal';
  const links = portal ? portalLinks : internalLinks;
  const home = portal ? '/portal' : '/modulos';
  const label = portal ? 'Portal cliente' : 'Centro de operaciones';
  const current = links.find((link) => isCurrent(pathname, link.href));
  const fastLinks = portal ? portalLinks : [
    modulesLink, homeLink, plantLink, qualityLink, materialsLink,
  ];
  const menuOpen = openAt === pathname;

  function navLink(item: NavItem, compact = false) {
    const Icon = item.icon;
    const active = isCurrent(pathname, item.href);
    return (
      <Link href={item.href} key={item.href} className="nav-link" data-active={active} aria-current={pathname === item.href ? 'page' : undefined}
        onClick={() => setOpenAt(null)}>
        <Icon size={20} aria-hidden="true" />
        <span>{compact && 'short' in item ? item.short : item.label}</span>
      </Link>
    );
  }

  return (
    <div className="app-shell">
      <a href="#contenido" className="skip-link">Saltar al contenido</a>
      <aside className="sidebar">
        <Brand href={home} />
        <nav aria-label={portal ? 'Portal cliente' : 'Navegación interna'}>
          {links.map((item) => navLink(item))}
        </nav>
        <div className="sidebar-foot">
          <Link href={portal ? '/modulos' : '/portal'} className="sidebar-link">
            <ArrowRightLeft size={17} aria-hidden="true" />{portal ? 'Vista interna' : 'Vista del cliente'}
          </Link>
          <Link href="/acceso" className="sidebar-link"><LogOut size={17} aria-hidden="true" />Salir de la demo</Link>
        </div>
      </aside>
      <div className="shell-content">
        <header className="topbar">
          <div className="topbar-title">
            <PanelsTopLeft size={16} aria-hidden="true" />
            <span>{label}</span><span className="breadcrumb-divider">/</span><strong>{current?.label ?? 'Inicio'}</strong>
          </div>
          <div className="mobile-brand"><Brand href={home} /></div>
          <div className="topbar-right">
            <span className="demo-tag"><span aria-hidden="true" />Datos de ejemplo</span>
            <span className="avatar" title={portal ? 'Cliente de ejemplo' : 'Supervisor de ejemplo'}>{portal ? 'CL' : 'CM'}</span>
            <button type="button" className="mobile-menu-button icon-button" aria-label="Todas las secciones"
              aria-expanded={menuOpen} aria-controls="mobile-sections"
              onClick={() => setOpenAt(menuOpen ? null : pathname)}>
              <Menu size={21} aria-hidden="true" />
            </button>
          </div>
        </header>
        {menuOpen && (
          <nav id="mobile-sections" className="mobile-menu" aria-label="Todas las secciones"
            onKeyDown={(event) => { if (event.key === 'Escape') setOpenAt(null); }}>
            {links.map((item) => navLink(item))}
            <Link className="nav-link" href={portal ? '/modulos' : '/portal'}>
              <ArrowRightLeft size={20} aria-hidden="true" />{portal ? 'Vista interna' : 'Vista del cliente'}
            </Link>
            <Link className="nav-link" href="/acceso"><LogOut size={20} aria-hidden="true" />Salir de la demo</Link>
          </nav>
        )}
        <main className="main-content" id="contenido" tabIndex={-1}>{children}</main>
        <footer className="shell-footer"><Gauge size={15} aria-hidden="true" />SYCLOX · Prototipo de HANEX</footer>
      </div>
      <nav className="bottom-nav" aria-label="Navegación rápida">
        {fastLinks.map((item) => navLink(item, true))}
      </nav>
    </div>
  );
}
