import { useState, type ReactNode } from 'react';
import { mensajeDeError } from '../lib/errores';
import { exportarExcel, type Columna, type Hoja } from '../lib/excel';
import { fmtCostoUnitario, fmtNumero, fmtUsd } from '../lib/formato';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso } from '../ui/Estados';

const cantidad = new Intl.NumberFormat('es-SV', { maximumFractionDigits: 4 });
const fechaUTC = new Intl.DateTimeFormat('es-SV', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const fechaHoraUTC = new Intl.DateTimeFormat('es-SV', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

/** Lo mismo que va al Excel, con el formato de la pantalla. */
function mostrar<T>(c: Columna<T>, fila: T): ReactNode {
  const v = c.valor(fila);
  if (v == null || v === '') return <span className="text-tenue">—</span>;
  if (v instanceof Date) return c.formato === 'fechaHora' ? fechaHoraUTC.format(v) : fechaUTC.format(v);
  if (typeof v !== 'number') return v;
  switch (c.formato) {
    case 'usd': return fmtUsd(v);
    case 'costo': return fmtCostoUnitario(v);
    case 'pct': return `${fmtNumero(v)} %`;
    case 'cantidad': return cantidad.format(v);
    default: return fmtNumero(v);
  }
}

const esNumero = (f?: string) => f === 'numero' || f === 'cantidad' || f === 'usd' || f === 'costo' || f === 'pct';

/** Tabla de reporte: en celular se desplaza de lado. */
export function TablaReporte<T>({ columnas, filas, clave, limite = 300, alTocar, seleccion, pie }: {
  columnas: Columna<T>[];
  filas: T[];
  clave: (f: T) => string;
  limite?: number;
  alTocar?: (f: T) => void;
  seleccion?: string | null;
  pie?: ReactNode;
}) {
  const visibles = filas.slice(0, limite);
  return (
    <div className="grid gap-2">
      <div className="tarjeta overflow-x-auto">
        <table className="w-full min-w-max text-sm">
          <thead className="bg-suave text-left text-xs text-tenue">
            <tr>
              {columnas.map((c) => (
                <th key={c.titulo} scope="col" className={`whitespace-nowrap px-3 py-2 font-semibold ${esNumero(c.formato) ? 'text-right' : ''}`}>{c.titulo}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {visibles.map((f) => {
              const k = clave(f);
              return (
                <tr key={k}
                  className={`${alTocar ? 'cursor-pointer hover:bg-suave' : ''} ${seleccion === k ? 'bg-alerta-fondo/60' : ''}`}
                  onClick={alTocar ? () => alTocar(f) : undefined}
                  onKeyDown={alTocar ? (e) => { if (e.key === 'Enter') alTocar(f); } : undefined}
                  tabIndex={alTocar ? 0 : undefined}>
                  {columnas.map((c) => (
                    <td key={c.titulo} className={`whitespace-nowrap px-3 py-2 ${esNumero(c.formato) ? 'num text-right font-mono' : ''}`}>{mostrar(c, f)}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {pie && <tfoot className="border-t-2 border-linea bg-suave font-semibold">{pie}</tfoot>}
        </table>
      </div>
      {filas.length > limite && (
        <p className="text-xs text-tenue">En pantalla se muestran las primeras {fmtNumero(limite)} de {fmtNumero(filas.length)} filas. El Excel las incluye todas.</p>
      )}
    </div>
  );
}

/** «Exportar a Excel»: solo con el permiso de exportar del proyecto (lo controla la app). */
// Cada hoja tiene su propio tipo de fila.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type HojaCualquiera = Hoja<any>;

export function BotonExportar({ archivo, hojas, deshabilitado }: { archivo: () => string; hojas: () => HojaCualquiera[]; deshabilitado?: boolean }) {
  const proyecto = useProyecto();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Sin el permiso no se muestra el botón (el encabezado de Reportes lo explica).
  if (!proyecto.permisos.exportar) return null;
  async function exportar() {
    setOcupado(true);
    setError(null);
    try {
      await exportarExcel(archivo(), hojas());
    } catch (e) {
      setError(`No se pudo crear el archivo: ${mensajeDeError(e)}`);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="grid justify-items-end gap-1">
      <button type="button" className="boton" disabled={ocupado || deshabilitado} onClick={() => void exportar()}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
        {ocupado ? 'Creando archivo…' : 'Exportar a Excel'}
      </button>
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  );
}

/**
 * Trae todas las filas de una consulta, de 1000 en 1000
 * (la API de Supabase devuelve como máximo 1000 por petición).
 */
export async function traerTodo<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const todas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await pedir(desde, desde + 999);
    if (error) throw error;
    todas.push(...(data ?? []));
    if (!data || data.length < 1000) return todas;
  }
}

/** Divide una lista en grupos (para filtros «in» que no hagan la dirección demasiado larga). */
export function enGrupos<T>(lista: T[], tam = 150): T[][] {
  const grupos: T[][] = [];
  for (let i = 0; i < lista.length; i += tam) grupos.push(lista.slice(i, i + tam));
  return grupos;
}
