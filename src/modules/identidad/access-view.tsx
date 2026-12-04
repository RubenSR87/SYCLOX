'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Factory, KeyRound, ShieldCheck, Truck } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Brand } from '@/ui/brand';
import { workspaceEntry } from './workspace-access';

const DEV_ACCOUNTS = [
  {
    label: 'Interno completo',
    email: 'interno.admin@hanex.example',
    icon: 'internal',
  },
  {
    label: 'Consulta sin planos',
    email: 'consulta.sinplanos@hanex.example',
    icon: 'internal',
  },
  {
    label: 'Operario planta',
    email: 'operario.cnc@hanex.example',
    icon: 'internal',
  },
  {
    label: 'Cliente Minera Sierra Sur',
    email: 'cliente.a@sierrasur.example',
    icon: 'portal',
  },
  {
    label: 'Cliente Cordillera',
    email: 'cliente.b@cordillera.example',
    icon: 'portal',
  },
] as const;

export function AccessView({
  mode = 'login',
  status,
}: {
  mode?: 'login' | 'recovery';
  status?: 'vencida' | 'sin-acceso';
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const recovery = mode === 'recovery';

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });

      const payload = (await response.json().catch(() => null)) as
        | { detail?: string; session?: { ambito?: 'interno' | 'cliente' } }
        | null;

      if (!response.ok) {
        setErrorMessage(
          payload?.detail ?? 'Correo electrónico o contraseña incorrectos, o cuenta no habilitada.',
        );
        return;
      }

      const targetRoute = workspaceEntry(payload?.session?.ambito ?? 'interno');
      router.push(targetRoute);
      router.refresh();
    } catch {
      setErrorMessage('No se pudo conectar con el servidor de autenticación.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (recovery) {
      setSubmitting(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      try {
        const response = await fetch('/api/auth/forget-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const payload = (await response.json().catch(() => null)) as { detail?: string } | null;
        if (!response.ok) {
          setErrorMessage(payload?.detail ?? 'Ingresa un correo electrónico válido.');
          return;
        }
        setSuccessMessage(
          'Solicitud registrada localmente. El administrador validará el canal de entrega antes de activar envíos externos.',
        );
      } catch {
        setErrorMessage('No se pudo registrar la solicitud de recuperación.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    await submitCredentials(email, password);
  }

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
          <div>
            <p className="eyebrow">Plataforma de gestión industrial</p>
            <h2>Terminal de planta</h2>
          </div>
        </div>
        <div className="panel access-card">
          <p className="eyebrow">
            <ShieldCheck size={13} aria-hidden="true" /> Acceso autorizado
          </p>
          <h1>{recovery ? 'Recuperar acceso' : 'Iniciar sesión'}</h1>
          <p className="muted">
            {recovery
              ? 'Ingresa el correo asociado a tu cuenta HANEX.'
              : 'Usa el correo y la contraseña de tu cuenta HANEX.'}
          </p>
          {status && (
            <p className="access-error" role="status">
              {status === 'vencida'
                ? 'Tu sesión ha vencido. Inicia sesión de nuevo para continuar.'
                : 'Acceso no disponible. Ingresa con una cuenta autorizada.'}
            </p>
          )}
          <form className="stack" method="post" onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="correo">Correo electrónico</label>
              <input
                id="correo"
                name="email"
                type="email"
                placeholder="nombre@empresa.example"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
              />
            </div>
            {!recovery && (
              <div className="field">
                <label htmlFor="contrasena">Contraseña</label>
                <div className="password-box">
                  <input
                    id="contrasena"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setErrorMessage(null);
                    }}
                  />
                  <button
                    className="icon-button"
                    type="button"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                  </button>
                </div>
              </div>
            )}
            {errorMessage && (
              <p className="access-error" role="alert">
                {errorMessage}
              </p>
            )}
            {successMessage && (
              <p className="form-feedback" role="status">
                {successMessage}
              </p>
            )}
            <button type="submit" className="button button--primary" disabled={submitting}>
              {recovery ? <KeyRound size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
              {submitting
                ? recovery
                  ? 'Registrando...'
                  : 'Verificando acceso...'
                : recovery
                  ? 'Registrar solicitud'
                  : 'Iniciar sesión'}
            </button>
          </form>
          {recovery ? (
            <Link href="/acceso" className="button button--quiet">
              <ArrowLeft size={16} aria-hidden="true" />
              Volver al acceso
            </Link>
          ) : (
            <Link className="text-link" href="/recuperar-acceso">
              ¿Necesitas recuperar el acceso?
            </Link>
          )}
        </div>
        {!recovery && (
          <div className="access-demo">
            <strong>Cuentas sintéticas de desarrollo</strong>
            <p className="muted small">
              Contraseña común de prueba: <span className="code">Hanex2026!</span>. El acceso inicia sesión real con cookie firmada.
            </p>
            <div className="actions">
              {DEV_ACCOUNTS.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  disabled={submitting}
                  className={account.icon === 'internal' ? 'button button--dark' : 'button button--secondary'}
                  onClick={() => {
                    setEmail(account.email);
                    setPassword('Hanex2026!');
                    void submitCredentials(account.email, 'Hanex2026!');
                  }}
                >
                  {account.icon === 'internal' ? (
                    <Factory size={17} aria-hidden="true" />
                  ) : (
                    <Truck size={17} aria-hidden="true" />
                  )}
                  {account.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
