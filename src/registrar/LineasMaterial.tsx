import type { ReactNode } from 'react';
import { factorDe, redondear4, type MaterialCatalogo } from '../lib/catalogo';
import { fmtCantidad } from '../lib/formato';
import { Llave } from '../ui/Estados';
import type { TipoDiferencia } from '../recepcion/diferencias';

export type Linea = {
  clave: string;
  material: MaterialCatalogo;
  /** Texto tal como lo escribe la persona (acepta coma o punto decimal). */
  cantidad: string;
  unidad: string;
  /** Costo por unidad registrada (solo con «ver costos»). Vacío = lo calcula la base. */
  costo: string;
  /** Línea de la orden de compra que se está recibiendo. */
  reqLinea?: { id: string };
  diferencia?: { tipo?: TipoDiferencia; descripcionHoja?: string; nota?: string };
  /** Nivel o frente al que se destina una línea de requisición. */
  frenteId?: string;
  /** Solo en ajustes: 1 suma (sobrante), -1 resta (faltante o merma). */
  signo?: 1 | -1;
};

/** "1,5" o "1.5" → 1.5. Vacío o inválido → null. */
export function leerNumero(texto: string): number | null {
  const limpio = texto.trim().replace(/\s/g, '').replace(',', '.');
  if (!limpio) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

/** Cantidad de la línea en la unidad base del material, o null si no es válida. */
export function cantidadBase(l: Linea): number | null {
  const n = leerNumero(l.cantidad);
  const f = factorDe(l.material, l.unidad);
  if (n == null || f == null) return null;
  return redondear4(n * f);
}

type Props = {
  lineas: Linea[];
  cambiar: (lineas: Linea[]) => void;
  mostrarCosto: boolean;
  /** Texto pequeño a la derecha del nombre (p. ej. «pendiente 2 rollos» o «hay 120 m»). */
  info?: (l: Linea) => ReactNode;
  /** Aviso debajo de la línea (diferencia con la OC, stock insuficiente…). */
  aviso?: (l: Linea) => ReactNode;
  ayudaCosto?: (l: Linea) => string;
  /** Control adicional encima de la cantidad (p. ej. «Suma / Resta» en ajustes). */
  extra?: (l: Linea) => ReactNode;
  deshabilitado?: boolean;
};

export function LineasMaterial({ lineas, cambiar, mostrarCosto, info, aviso, ayudaCosto, extra, deshabilitado }: Props) {
  function actualizar(clave: string, cambio: Partial<Linea>) {
    cambiar(lineas.map((l) => (l.clave === clave ? { ...l, ...cambio } : l)));
  }

  if (lineas.length === 0) {
    return <p className="rounded-md border border-dashed border-linea px-3 py-4 text-center text-sm text-tenue">Todavía no hay materiales. Búscalos abajo para agregarlos.</p>;
  }

  return (
    <ul className="grid gap-2">
      {lineas.map((l) => {
        const base = cantidadBase(l);
        const n = leerNumero(l.cantidad);
        const invalida = l.cantidad.trim() !== '' && (n == null || n <= 0);
        const equivalencia = base != null && l.unidad !== l.material.unidad_base ? `= ${fmtCantidad(base, l.material.unidad_base)}` : null;
        return (
          <li key={l.clave} className="tarjeta grid gap-2 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold leading-tight">{l.material.descripcion}</p>
                <p className="text-xs text-tenue"><span className="font-mono">{l.material.codigo}</span>{l.reqLinea && ' · de la orden de compra'}</p>
              </div>
              <div className="flex shrink-0 items-start gap-2">
                {info && <span className="text-right text-xs text-tenue">{info(l)}</span>}
                <button
                  type="button"
                  className="-mr-1 -mt-1 rounded px-2 py-1 text-lg leading-none text-tenue hover:bg-suave hover:text-error"
                  aria-label={`Quitar ${l.material.descripcion}`}
                  disabled={deshabilitado}
                  onClick={() => cambiar(lineas.filter((x) => x.clave !== l.clave))}
                >×</button>
              </div>
            </div>
            {extra?.(l)}
            <div className={`grid gap-2 ${mostrarCosto ? 'sm:grid-cols-[minmax(0,1fr)_8rem_10rem]' : 'grid-cols-[minmax(0,1fr)_8rem]'}`}>
              <label className="grid gap-1">
                <span className="sr-only">Cantidad</span>
                <input
                  className={`campo num font-mono ${invalida ? 'border-error' : ''}`}
                  inputMode="decimal"
                  placeholder="Cantidad"
                  aria-invalid={invalida}
                  value={l.cantidad}
                  disabled={deshabilitado}
                  onChange={(e) => actualizar(l.clave, { cantidad: e.target.value })}
                />
              </label>
              <label className="grid gap-1">
                <span className="sr-only">Unidad</span>
                <select className="campo" value={l.unidad} disabled={deshabilitado} onChange={(e) => actualizar(l.clave, { unidad: e.target.value })}>
                  {l.material.unidades.map((u) => (
                    <option key={u.unidad} value={u.unidad}>
                      {u.unidad}{u.factor !== 1 ? ` (${fmtCantidad(u.factor, l.material.unidad_base)})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              {mostrarCosto && (
                <label className="grid gap-1 max-sm:col-span-2">
                  <span className="sr-only">Costo por {l.unidad}</span>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tenue">$</span>
                    <input
                      className="campo num pl-6 font-mono"
                      inputMode="decimal"
                      placeholder={`por ${l.unidad}`}
                      value={l.costo}
                      disabled={deshabilitado}
                      onChange={(e) => actualizar(l.clave, { costo: e.target.value })}
                    />
                  </div>
                </label>
              )}
            </div>
            {(equivalencia || (mostrarCosto && ayudaCosto)) && (
              <p className="flex flex-wrap justify-between gap-x-3 text-xs text-tenue">
                <span>{equivalencia}</span>
                {mostrarCosto && ayudaCosto && <span><Llave /> {ayudaCosto(l)}</span>}
              </p>
            )}
            {invalida && <p className="text-xs font-medium text-error">Escribe una cantidad mayor que cero.</p>}
            {aviso?.(l)}
          </li>
        );
      })}
    </ul>
  );
}
