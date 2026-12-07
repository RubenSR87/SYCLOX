import Image from 'next/image';
import Link from 'next/link';

export function Brand({
  href = '/',
  variant = 'compact',
}: {
  href?: string;
  variant?: 'compact' | 'full';
}) {
  if (variant === 'full') {
    return (
      <Link className="brand brand--full" href={href} aria-label="HANEX, inicio">
        <Image
          src="/media/brand/logo-hanex.png"
          alt="HANEX SAC — Creatividad y Precisión"
          width={170}
          height={110}
          className="brand-full-logo"
          priority
        />
      </Link>
    );
  }

  return (
    <Link className="brand" href={href} aria-label="HANEX, inicio">
      <span className="brand-mark" aria-hidden="true">
        <Image
          src="/media/brand/logo-hanex-mark.png"
          alt=""
          width={30}
          height={30}
          priority
        />
      </span>
      <span>
        <strong>HANEX</strong>
        <small>Gestión industrial</small>
      </span>
    </Link>
  );
}
