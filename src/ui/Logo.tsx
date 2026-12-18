import { useId } from 'react';

/** Ola de la marca CALCO (isotipo), con las coordenadas del SVG original de la marca. */
export const OLA_CALCO =
  'M62.865,211.891 C75.303,176.324 99.337,143.579 120.842,153.270 C145.033,164.172 154.052,203.755 177.604,226.586 C161.470,215.251 140.919,202.250 125.962,198.409 C104.836,192.985 84.436,196.903 62.865,211.891Z M249.296,171.893 C236.857,207.461 212.823,240.206 191.318,230.514 C167.127,219.613 158.108,180.030 134.556,157.199 C150.690,168.534 171.241,181.535 186.199,185.375 C207.324,190.800 227.724,186.881 249.296,171.893Z';

/** Ícono de la app: la ola naranja de CALCO sobre el azul marino de la marca. */
export function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  // id único: puede haber más de un logo en la misma página.
  const degradado = `ola-${useId().replace(/:/g, '')}`;
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={degradado} gradientUnits="userSpaceOnUse" x1="0" y1="151.614" x2="0" y2="232.545">
          <stop offset="0" stopColor="#E27500" />
          <stop offset="1" stopColor="#F82B08" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="12" fill="#1B2A4A" />
      <path d={OLA_CALCO} fill={`url(#${degradado})`} transform="translate(-6.52 -15.36) scale(0.2468)" />
    </svg>
  );
}
