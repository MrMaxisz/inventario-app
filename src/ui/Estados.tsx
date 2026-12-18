import type { ReactNode } from 'react';
import { mensajeDeError } from '../lib/errores';
import { useEnLinea } from '../lib/useEnLinea';

export function Cargando({ pantallaCompleta = false, texto = 'Cargando…' }: { pantallaCompleta?: boolean; texto?: string }) {
  // Sin conexión las consultas esperan (no fallan): se dice por qué no aparece nada.
  const enLinea = useEnLinea();
  if (!enLinea) {
    return (
      <div role="status" className={`grid place-items-center px-4 text-center text-tenue ${pantallaCompleta ? 'min-h-dvh' : 'py-12'}`}>
        Sin conexión: los datos se cargan cuando vuelva la señal.
      </div>
    );
  }
  return (
    <div role="status" className={`grid place-items-center text-tenue ${pantallaCompleta ? 'min-h-dvh' : 'py-12'}`}>
      <div className="flex items-center gap-3">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-linea border-t-acento motion-reduce:animate-none" />
        {texto}
      </div>
    </div>
  );
}

const ESTILOS = {
  error: 'bg-error-fondo text-error',
  alerta: 'bg-alerta-fondo text-alerta',
  ok: 'bg-ok-fondo text-ok',
  info: 'bg-suave text-tenue border border-linea',
} as const;

export function Aviso({ tipo = 'info', children }: { tipo?: keyof typeof ESTILOS; children: ReactNode }) {
  return <div role={tipo === 'error' ? 'alert' : undefined} className={`rounded-md px-3 py-2 text-sm ${ESTILOS[tipo]}`}>{children}</div>;
}

export function ErrorDeCarga({ error, reintentar }: { error: unknown; reintentar?: () => void }) {
  return (
    <div className="grid justify-items-start gap-2 py-6">
      <Aviso tipo="error">No se pudo cargar: {mensajeDeError(error)}</Aviso>
      {reintentar && <button className="boton" onClick={reintentar}>Reintentar</button>}
    </div>
  );
}

export function Vacio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-1 rounded-lg border border-dashed border-linea px-4 py-10 text-center">
      <p className="font-semibold">{titulo}</p>
      {children && <p className="max-w-md text-sm text-tenue">{children}</p>}
    </div>
  );
}

const PILL = {
  ok: 'bg-ok-fondo text-ok',
  alerta: 'bg-alerta-fondo text-alerta',
  error: 'bg-error-fondo text-error',
  neutro: 'bg-suave text-tenue border border-linea',
  rango: 'bg-tinta text-superficie',
} as const;

export function Pill({ tipo = 'neutro', children }: { tipo?: keyof typeof PILL; children: ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${PILL[tipo]}`}>{children}</span>;
}

/** Rango global: el CEO es un administrador que se muestra como «CEO». */
export const rangoGlobal = (p: { es_admin?: boolean | null; es_ceo?: boolean | null } | null | undefined) =>
  p?.es_ceo ? 'CEO' : p?.es_admin ? 'Administrador' : null;

/** Rango de la persona a la par de su nombre: «CEO» o «Administrador» y su rol en el proyecto, si tiene. */
export function Rangos({ esAdmin, esCeo = false, rol }: { esAdmin: boolean; esCeo?: boolean; rol?: string | null }) {
  const global = rangoGlobal({ es_admin: esAdmin, es_ceo: esCeo });
  if (!global && !rol) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {global && <Pill tipo="rango">{global}</Pill>}
      {rol && <Pill>{rol}</Pill>}
    </span>
  );
}

/** Marca un dato que solo aparece con el permiso «ver costos». */
export function Llave() {
  return <span title="Visible solo con el permiso «ver costos»" className="text-xs font-semibold text-llave">🔑</span>;
}
