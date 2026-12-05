// Exportar a Excel (.xlsx). En la web el navegador lo descarga; en el escritorio
// se guarda con el «Guardar como» de Windows. La librería se descarga solo
// cuando alguien exporta, para no hacer más pesada la carga de la app.

import { avisarArchivoGuardado, esEscritorio, guardarArchivo } from '../escritorio/escritorio';

export type Formato = 'texto' | 'numero' | 'cantidad' | 'usd' | 'costo' | 'pct' | 'fecha' | 'fechaHora';

export type Columna<T> = {
  titulo: string;
  valor: (fila: T) => string | number | Date | null | undefined;
  formato?: Formato;
  ancho?: number;
};

export type Hoja<T> = { nombre: string; columnas: Columna<T>[]; filas: T[]; notas?: string[] };

const FORMATOS: Partial<Record<Formato, string>> = {
  numero: '#,##0',
  cantidad: '#,##0.####',
  usd: '"$"#,##0.00',
  costo: '"$"#,##0.00##',
  pct: '0.0"%"',
  fecha: 'dd/mm/yyyy',
  fechaHora: 'dd/mm/yyyy hh:mm',
};

const partesSV = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/El_Salvador', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/**
 * Excel no guarda zona horaria: se escribe la hora tal como se ve en El Salvador.
 * Una fecha sin hora ("2026-12-01") se escribe tal cual.
 */
export function fechaExcel(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date(`${iso}T00:00:00Z`);
  const p = Object.fromEntries(partesSV.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return new Date(Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!));
}

/** Nombre de archivo seguro: «existencias-DEMO-A-2026-12-02.xlsx» (si ya termina en una fecha, no agrega la de hoy). */
export function nombreArchivo(...partes: string[]): string {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/El_Salvador' }).format(new Date());
  const conFecha = /^\d{4}-\d{2}-\d{2}$/.test(partes.at(-1) ?? '') ? partes : [...partes, hoy];
  const base = conFecha.join('-').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9-]+/g, '-').replace(/-+/g, '-');
  return `${base.replace(/^-|-$/g, '')}.xlsx`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function exportarExcel(archivo: string, hojas: Hoja<any>[]): Promise<void> {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const datos = hojas.map((h) => {
    const notas = (h.notas ?? []).map((n) => [{ value: n, fontStyle: 'italic' as const }]);
    const encabezado = h.columnas.map((c) => ({ value: c.titulo, fontWeight: 'bold' as const, backgroundColor: '#EEF2F5' }));
    const filas = h.filas.map((f) =>
      h.columnas.map((c) => {
        const v = c.valor(f);
        if (v == null || v === '') return null;
        // «#,##0.####» deja un punto al final de los enteros en Excel («378.»).
        const formato = c.formato === 'cantidad' && typeof v === 'number' && Number.isInteger(v) ? FORMATOS.numero : c.formato ? FORMATOS[c.formato] : undefined;
        if (v instanceof Date) return { value: v, type: Date, format: formato ?? FORMATOS.fecha };
        return formato && typeof v === 'number' ? { value: v, format: formato } : { value: v };
      }),
    );
    return {
      data: [...notas, ...(notas.length ? [[null]] : []), encabezado, ...filas],
      sheet: h.nombre.slice(0, 31),
      columns: h.columnas.map((c) => ({ width: c.ancho ?? Math.max(10, Math.min(40, c.titulo.length + 2)) })),
      stickyRowsCount: notas.length ? notas.length + 2 : 1,
    };
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const libro = writeExcelFile(datos as any);
  if (esEscritorio()) {
    // En el escritorio no hay descargas del navegador: se usa el «Guardar como» de Windows.
    const ruta = await guardarArchivo(archivo, await libro.toBlob());
    if (ruta) avisarArchivoGuardado(ruta); // si la persona cancela, no pasa nada
    return;
  }
  await libro.toFile(archivo);
}
