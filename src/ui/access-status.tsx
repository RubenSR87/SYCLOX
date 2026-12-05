import { Brand } from '@/ui/brand';
import { ButtonLink } from '@/ui/primitives';

export function AccessStatus({ title, detail, href = '/modulos', action = 'Volver a módulos' }: {
  title: string; detail: string; href?: '/modulos' | '/acceso'; action?: string;
}) {
  return <main className="error-page">
    <Brand href={href} />
    <h1>{title}</h1>
    <p className="muted">{detail}</p>
    <ButtonLink href={href} variant="primary">{action}</ButtonLink>
  </main>;
}
