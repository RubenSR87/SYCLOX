import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  registerPasswordRecoveryRequest,
  SESSION_COOKIE_NAME,
  signInWithEmail,
  signOutByCookieValue,
} from '@/server/auth/session-service';
import { DomainError, toProblemResponse } from '@/server/http/problem';
import { privateHeaders, readJsonBody, verifySameOrigin } from '@/server/http/response';

function applySessionCookie(response: NextResponse, cookieValue: string, expiresAt: Date) {
  response.cookies.set(SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
    secure: process.env.NODE_ENV === 'production',
  });
}

function clearSessionCookie(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: process.env.NODE_ENV === 'production',
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ all: string[] }> },
) {
  try {
    verifySameOrigin(request);
    const { all } = await context.params;
    const action = all.join('/');

    if (action === 'sign-in/email') {
      const body = await readJsonBody<{ email?: unknown; password?: unknown }>(request);
      const email = typeof body.email === 'string' ? body.email : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const result = await signInWithEmail({ email, password });

      const response = NextResponse.json(
        {
          user: result.session.usuario,
          session: result.session,
        },
        { status: 200, headers: privateHeaders() },
      );
      applySessionCookie(response, result.cookieValue, result.expiresAt);
      return response;
    }

    if (action === 'sign-out') {
      const cookieStore = await cookies();
      const cookieValue = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      await signOutByCookieValue(cookieValue);
      const response = NextResponse.json({ ok: true }, { status: 200, headers: privateHeaders() });
      clearSessionCookie(response);
      return response;
    }

    if (action === 'forget-password') {
      const body = await readJsonBody<{ email?: unknown }>(request);
      const email = typeof body.email === 'string' ? body.email : '';
      const result = await registerPasswordRecoveryRequest(email);
      return NextResponse.json(result, { status: 200, headers: privateHeaders() });
    }

    throw new DomainError({
      status: 404,
      code: 'RECURSO_NO_DISPONIBLE',
      detail: 'La operación de autenticación solicitada no existe.',
    });
  } catch (error) {
    return toProblemResponse(error);
  }
}
