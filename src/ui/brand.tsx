import Link from 'next/link';

export function Brand({ href = '/' }: { href?: string }) {
  return (
    <Link className="brand" href={href} aria-label="HANEX, inicio">
      <span className="brand-mark" aria-hidden="true">H</span>
      <span>
        <strong>HANEX</strong>
        <small>Gestión industrial</small>
      </span>
    </Link>
  );
}
