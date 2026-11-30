'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Factory, KeyRound, ShieldCheck, Truck } from 'lucide-react';
import { useState } from 'react';
import { Brand } from '@/ui/brand';

export function AccessView({ mode = 'login', status }: { mode?: 'login' | 'recovery'; status?: 'vencida' | 'sin-acceso' }) {
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const recovery = mode === 'recovery';
  return (
    <main className="access-layout">
      <div className="access-image">
        <Image src="/media/stitch/taller-movil.webp" alt="" fill sizes="(max-width: 600px) 100vw, 56vw" preload />
        <div>
          <p className="eyebrow">Plataforma de gestión industrial</p>
          <h2>Del taller al seguimiento en campo</h2>
          <p>Consulta piezas, órdenes de fabricación y propuestas comerciales en HANEX.</p>
        </div>
      </div>
      <section className="access-content" aria-label="Acceso HANEX">
        <Brand href="/acceso" />
        <div className="image-banner access-mobile-banner">
          <Image src="/media/stitch/taller-movil.webp" alt="" fill sizes="100vw" />
          <div><p className="eyebrow">Plataforma de gestión industrial</p><h2>Terminal de planta</h2></div>
        </div>
        <div className="panel access-card">
          <p className="eyebrow"><ShieldCheck size={13} aria-hidden="true" /> Acceso autorizado</p>
          <h1>{recovery ? 'Recuperar acceso' : 'Iniciar sesión'}</h1>
          <p className="muted">{recovery ? 'Ingresa el correo asociado a tu cuenta HANEX.' : 'Usa el correo y la contraseña de tu cuenta HANEX.'}</p>
          {status && <p className="access-error" role="status">{status === 'vencida'
            ? 'La sesión de ejemplo venció. Ingresa de nuevo para continuar.'
            : 'Acceso no disponible. Ingresa con una cuenta autorizada.'}</p>}
          <form className="stack" method="post" onSubmit={(event) => { event.preventDefault(); setSubmitted(true); }} onChange={() => setSubmitted(false)}>
            <div className="field">
              <label htmlFor="correo">Correo electrónico</label>
              <input id="correo" type="email" placeholder="nombre@empresa.example" autoComplete="username" required />
            </div>
            {!recovery && (
              <div className="field">
                <label htmlFor="contrasena">Contraseña</label>
                <div className="password-box">
                  <input id="contrasena" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required />
                  <button className="icon-button" type="button" aria-pressed={showPassword}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                  </button>
                </div>
              </div>
            )}
            {submitted && <p className="access-error" role="status">{recovery
              ? 'Recuperación simulada. La demo no envía correos.'
              : 'La autenticación está pendiente de integración. Abre una vista de demostración.'}</p>}
            <button type="submit" className="button button--primary">
              {recovery ? <KeyRound size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
              {recovery ? 'Simular solicitud' : 'Iniciar sesión'}
            </button>
          </form>
          {recovery ? (
            <Link href="/acceso" className="button button--quiet"><ArrowLeft size={16} aria-hidden="true" />Volver al acceso</Link>
          ) : (
            <Link className="text-link" href="/recuperar-acceso">¿Necesitas recuperar el acceso?</Link>
          )}
        </div>
        {!recovery && (
          <div className="access-demo">
            <strong>Explorar la demostración</strong>
            <p className="muted small">Las vistas contienen datos de ejemplo y se abren sin cuenta.</p>
            <div className="actions">
              <Link className="button button--dark" href="/inicio"><Factory size={17} aria-hidden="true" />Vista interna</Link>
              <Link className="button button--secondary" href="/portal"><Truck size={17} aria-hidden="true" />Portal cliente</Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
