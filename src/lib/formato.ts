// Formatos de número, moneda, fecha y unidades para El Salvador (USD).

const numero = new Intl.NumberFormat('es-SV', { maximumFractionDigits: 2 });
const cantidadExacta = new Intl.NumberFormat('es-SV', { maximumFractionDigits: 4 });
const moneda = new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });
const costoUnitario = new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 4 });
const fechaCorta = new Intl.DateTimeFormat('es-SV', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/El_Salvador' });
const fechaHoraCorta = new Intl.DateTimeFormat('es-SV', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/El_Salvador',
});

export const fmtNumero = (n: number | null | undefined) => (n == null ? '—' : numero.format(n));
export const fmtUsd = (n: number | null | undefined) => (n == null ? '—' : moneda.format(n));
export const fmtCostoUnitario = (n: number | null | undefined) => (n == null ? '—' : costoUnitario.format(n));
const soloFecha = new Intl.DateTimeFormat('es-SV', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
/** Fecha corta. Una fecha sin hora ("2026-12-01") se muestra tal cual, sin cambiar de día por la zona horaria. */
export const fmtFecha = (iso: string | null | undefined) => {
  if (!iso) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return soloFecha.format(new Date(`${iso}T00:00:00Z`));
  return fechaCorta.format(new Date(iso));
};
/** Fecha de hoy en El Salvador (AAAA-MM-DD). */
export function hoySV(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/El_Salvador' }).format(new Date());
}

export const fmtFechaHora = (iso: string | null | undefined) => (iso ? fechaHoraCorta.format(new Date(iso)) : '—');

const ABREVIADAS = new Set(['m', 'u', 'kg', 'gal']);

/** "3 rollos", "1 caja", "12 m" */
export function fmtCantidad(n: number | null | undefined, unidad: string, exacta = false): string {
  if (n == null) return '—';
  const texto = (exacta ? cantidadExacta : numero).format(n);
  if (ABREVIADAS.has(unidad)) return `${texto} ${unidad}`;
  return `${texto} ${n === 1 ? unidad : `${unidad}s`}`;
}

export type UnidadAlterna = { unidad: string; factor: number };

/** Cantidad base expresada en la presentación de compra más grande que tenga sentido. */
export function presentacion(cantidadBase: number, alternas: UnidadAlterna[]): string | null {
  const util = alternas
    .filter((a) => a.factor > 1 && cantidadBase >= a.factor)
    .sort((a, b) => b.factor - a.factor)[0];
  if (!util) return null;
  return fmtCantidad(Math.round((cantidadBase / util.factor) * 100) / 100, util.unidad);
}

const TIPOS: Record<string, string> = {
  carga_inicial: 'Carga inicial',
  entrada: 'Entrada',
  compra_urgente: 'Compra urgente',
  salida: 'Salida',
  devolucion: 'Devolución',
  traslado: 'Traslado',
  ajuste: 'Ajuste',
  reversion: 'Reversión',
};
export const nombreTipoMovimiento = (t: string) => TIPOS[t] ?? t;

const ROLES: Record<string, string> = {
  compras: 'Compras',
  gerente: 'Supervisor general',
  jefe_bodega: 'Jefe de bodega',
  bodeguero: 'Bodeguero',
  residente: 'Residente',
  residente_suplente: 'Residente suplente',
  supervisor: 'Supervisor',
  tecnico: 'Técnico',
  auxiliar: 'Auxiliar',
  lectura: 'Solo lectura',
  transporte: 'Transporte',
};
export const nombreRol = (r: string) => ROLES[r] ?? r;
