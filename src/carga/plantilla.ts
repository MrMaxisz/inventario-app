// Carga inicial desde Excel: arma la plantilla y revisa el archivo que sube la
// persona. Todo pasa en el navegador; la base vuelve a validar al confirmar.

import type { Material, Unidad } from '../catalogo/api';
import { exportarExcel, nombreArchivo, type Columna } from '../lib/excel';
import { fmtCantidad } from '../lib/formato';

export const MAX_FILAS = 1000;

/** Títulos de columna de la plantilla (también se aceptan sin tildes ni mayúsculas). */
export const COLUMNAS = {
  codigo: 'Código',
  descripcion: 'Descripción',
  categoria: 'Categoría',
  unidadBase: 'Unidad base',
  cantidad: 'Cantidad',
  unidad: 'Unidad',
  costo: 'Costo unitario (USD)',
} as const;

type Campo = keyof typeof COLUMNAS;

export type FilaRevisada = {
  /** Fila del Excel (como la ve la persona). */
  fila: number;
  codigo: string;
  descripcion: string;
  categoria: string;
  /** Material del catálogo, o null si es nuevo. */
  material: Material | null;
  unidadBase: string;
  cantidad: number | null;
  unidad: string;
  factor: number;
  costo: number | null;
  errores: string[];
  /** Sin cantidad (o cantidad 0): no se carga. */
  omitida: boolean;
};

export type Revision = {
  hoja: string;
  filas: FilaRevisada[];
  /** Problemas del archivo completo (no de una fila). */
  generales: string[];
  /** Hay costos escritos pero la persona no puede ver costos: no se toman. */
  costosIgnorados: boolean;
};

export type Lote = {
  nuevos: { fila: number; codigo: string; descripcion: string; categoria: string; unidad_base: string }[];
  lineas: { fila: number; codigo: string; cantidad: number; unidad: string; costo_unitario: number | null }[];
};

// -----------------------------------------------------------------------------
// Plantilla
// -----------------------------------------------------------------------------

type FilaPlantilla = { m: Material };

/** Descarga la plantilla con el catálogo activo, lista para escribir las cantidades. */
export async function descargarPlantilla(proyecto: { codigo: string; nombre: string }, materiales: Material[], unidades: Unidad[], verCostos: boolean) {
  const activos = materiales
    .filter((m) => m.activo)
    .sort((a, b) => a.categoria.localeCompare(b.categoria, 'es') || a.descripcion.localeCompare(b.descripcion, 'es'));

  const columnas: Columna<FilaPlantilla>[] = [
    { titulo: COLUMNAS.codigo, valor: (f) => f.m.codigo, ancho: 16 },
    { titulo: COLUMNAS.descripcion, valor: (f) => f.m.descripcion, ancho: 44 },
    { titulo: COLUMNAS.categoria, valor: (f) => f.m.categoria, ancho: 16 },
    { titulo: COLUMNAS.unidadBase, valor: (f) => f.m.unidad_base, ancho: 12 },
    { titulo: COLUMNAS.cantidad, valor: () => null, formato: 'cantidad', ancho: 12 },
    { titulo: COLUMNAS.unidad, valor: () => null, ancho: 10 },
    ...(verCostos ? [{ titulo: COLUMNAS.costo, valor: () => null, formato: 'costo' as const, ancho: 20 }] : []),
    {
      titulo: 'Unidades posibles (referencia)',
      valor: (f) => [f.m.unidad_base, ...f.m.alternas.map((a) => `${a.unidad} (= ${fmtCantidad(a.factor, f.m.unidad_base)})`)].join(', '),
      ancho: 36,
    },
  ];

  await exportarExcel(nombreArchivo('plantilla-carga-inicial', proyecto.codigo), [
    {
      nombre: 'Inventario',
      columnas,
      filas: activos.map((m) => ({ m })),
      notas: [
        `Carga inicial · ${proyecto.codigo} · ${proyecto.nombre}`,
        'Escribe en «Cantidad» lo que hay hoy en la bodega. Las filas sin cantidad no se cargan.',
        `«Unidad»: déjala vacía para usar la unidad base, o escribe una de «Unidades posibles».${verCostos ? ' «Costo unitario»: en USD por esa unidad (opcional).' : ''}`,
        'Material que no está en la lista: agrega una fila con código, descripción, categoría y unidad base (ver la hoja «Unidades»).',
      ],
    },
    {
      nombre: 'Unidades',
      columnas: [
        { titulo: 'Código', valor: (u: Unidad) => u.codigo, ancho: 12 },
        { titulo: 'Nombre', valor: (u: Unidad) => u.nombre, ancho: 24 },
      ],
      filas: [...unidades].sort((a, b) => a.codigo.localeCompare(b.codigo, 'es')),
      notas: ['Unidades que existen en el catálogo. Para una nueva, pídesela al administrador.'],
    },
  ]);
}

// -----------------------------------------------------------------------------
// Lectura y revisión
// -----------------------------------------------------------------------------

type Celda = string | number | boolean | Date | null;

const normal = (t: unknown) =>
  String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');

function campoDe(titulo: Celda): Campo | null {
  const t = normal(titulo);
  if (!t) return null;
  if (t === 'codigo' || t.startsWith('codigo ')) return 'codigo';
  if (t === 'descripcion' || t === 'material' || t.startsWith('descripcion ')) return 'descripcion';
  if (t === 'categoria' || t.startsWith('categoria ')) return 'categoria';
  if (t.startsWith('unidad base')) return 'unidadBase';
  if (t === 'unidad' || t.startsWith('unidad de') || t === 'unidad (opcional)') return 'unidad';
  if (t === 'cantidad' || t.startsWith('cantidad ')) return 'cantidad';
  if (t.startsWith('costo')) return 'costo';
  return null;
}

/** Busca la fila de títulos (con «Código» y «Cantidad») entre las primeras 20. */
function encontrarTitulos(datos: Celda[][]): { indice: number; columnas: Partial<Record<Campo, number>> } | null {
  for (let i = 0; i < Math.min(20, datos.length); i++) {
    const columnas: Partial<Record<Campo, number>> = {};
    (datos[i] ?? []).forEach((celda, j) => {
      const campo = campoDe(celda);
      if (campo && columnas[campo] === undefined) columnas[campo] = j;
    });
    if (columnas.codigo !== undefined && columnas.cantidad !== undefined) return { indice: i, columnas };
  }
  return null;
}

const texto = (c: Celda | undefined) => (c == null ? '' : c instanceof Date ? '' : String(c).trim());

/** Número de una celda: acepta 12, «12,5», «1 200» y «$1.25». undefined = vacía; NaN = no es número. */
function numero(c: Celda | undefined): number | undefined {
  if (c == null || c === '') return undefined;
  if (typeof c === 'number') return c;
  if (typeof c !== 'string') return NaN;
  const limpio = c.trim().replace(/\s/g, '').replace(/^\$/, '').replace(',', '.');
  if (!limpio) return undefined;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : NaN;
}

/** Lee el .xlsx y revisa cada fila contra el catálogo. */
export async function revisarArchivo(archivo: File, materiales: Material[], unidades: Unidad[], verCostos: boolean): Promise<Revision> {
  const { default: leerExcel } = await import('read-excel-file/browser');
  let hojas: { sheet: string; data: Celda[][] }[];
  try {
    hojas = await leerExcel(archivo);
  } catch {
    throw new Error('No se pudo leer el archivo. Debe ser un libro de Excel (.xlsx); si es .xls o .csv, ábrelo en Excel y guárdalo como .xlsx.');
  }

  let hallada: { hoja: string; datos: Celda[][]; titulos: NonNullable<ReturnType<typeof encontrarTitulos>> } | null = null;
  // Primero la hoja «Inventario» de la plantilla; si no, la primera que tenga los títulos.
  for (const h of [...hojas].sort((a, b) => Number(normal(b.sheet) === 'inventario') - Number(normal(a.sheet) === 'inventario'))) {
    const titulos = encontrarTitulos(h.data);
    if (titulos) {
      hallada = { hoja: h.sheet, datos: h.data, titulos };
      break;
    }
  }
  if (!hallada) {
    throw new Error('No encontré las columnas «Código» y «Cantidad». Usa la plantilla que descargas aquí, o pon esos títulos en la primera fila.');
  }

  const porCodigo = new Map<string, Material>();
  for (const m of materiales) {
    const clave = m.codigo.toLowerCase();
    // Si dos códigos solo cambian en mayúsculas, abajo se prefiere el idéntico.
    if (!porCodigo.has(clave)) porCodigo.set(clave, m);
  }
  const codigosUnidad = new Set(unidades.map((u) => u.codigo));
  const vistos = new Map<string, number>();
  const { columnas, indice } = hallada.titulos;
  const celda = (fila: Celda[], campo: Campo) => (columnas[campo] === undefined ? undefined : fila[columnas[campo]!]);

  const filas: FilaRevisada[] = [];
  let costosIgnorados = false;

  hallada.datos.slice(indice + 1).forEach((datos, i) => {
    const fila = indice + i + 2;
    if (!datos || datos.every((c) => c == null || texto(c) === '')) return;

    const codigo = texto(celda(datos, 'codigo'));
    const exacto = materiales.find((m) => m.codigo === codigo);
    const material = exacto ?? porCodigo.get(codigo.toLowerCase()) ?? null;
    const descripcion = material?.descripcion ?? texto(celda(datos, 'descripcion'));
    const categoria = material?.categoria ?? texto(celda(datos, 'categoria'));
    const baseEscrita = texto(celda(datos, 'unidadBase')).toLowerCase();
    const unidadBase = material?.unidad_base ?? baseEscrita;
    const unidad = texto(celda(datos, 'unidad')).toLowerCase() || unidadBase;
    const cant = numero(celda(datos, 'cantidad'));
    const costoLeido = numero(celda(datos, 'costo'));
    const errores: string[] = [];
    const omitida = cant === undefined || cant === 0;

    if (!omitida) {
      if (Number.isNaN(cant)) errores.push('La cantidad no es un número.');
      else if (cant! < 0) errores.push('La cantidad no puede ser negativa (para restar, usa un ajuste).');

      if (!codigo) errores.push('Falta el código.');
      else {
        const anterior = vistos.get(codigo.toLowerCase());
        if (anterior) errores.push(`Código repetido: ya está en la fila ${anterior}. Suma las cantidades en una sola fila.`);
        else vistos.set(codigo.toLowerCase(), fila);
      }

      if (material) {
        if (!material.activo) errores.push('Está desactivado en el catálogo. Actívalo primero o usa otro código.');
        if (baseEscrita && baseEscrita !== material.unidad_base) errores.push(`En el catálogo se cuenta en «${material.unidad_base}», no en «${baseEscrita}».`);
        if (unidad !== material.unidad_base && !material.alternas.some((a) => a.unidad === unidad)) {
          errores.push(`La unidad «${unidad}» no está configurada para este material. Usa: ${[material.unidad_base, ...material.alternas.map((a) => a.unidad)].join(', ')}.`);
        }
      } else if (codigo) {
        if (!descripcion) errores.push('Es un material nuevo: falta la descripción.');
        if (!baseEscrita) errores.push('Es un material nuevo: falta la unidad base.');
        else if (!codigosUnidad.has(baseEscrita)) errores.push(`La unidad base «${baseEscrita}» no existe en el catálogo (ver la hoja «Unidades»).`);
        if (baseEscrita && unidad !== baseEscrita) errores.push('Un material nuevo se carga en su unidad base. Sus presentaciones de compra se agregan después en el catálogo.');
      }

      if (costoLeido !== undefined) {
        if (!verCostos) costosIgnorados = true;
        else if (Number.isNaN(costoLeido)) errores.push('El costo no es un número.');
        else if (costoLeido < 0) errores.push('El costo no puede ser negativo.');
      }
    }

    const factor = material ? (unidad === material.unidad_base ? 1 : material.alternas.find((a) => a.unidad === unidad)?.factor ?? 1) : 1;
    filas.push({
      fila,
      codigo,
      descripcion,
      categoria,
      material,
      unidadBase,
      cantidad: cant === undefined || Number.isNaN(cant) ? null : cant,
      unidad,
      factor,
      costo: verCostos && costoLeido !== undefined && !Number.isNaN(costoLeido) ? costoLeido : null,
      errores,
      omitida,
    });
  });

  const generales: string[] = [];
  const aCargar = filas.filter((f) => !f.omitida).length;
  if (filas.length === 0) generales.push('La hoja no tiene filas debajo de los títulos.');
  else if (aCargar === 0) generales.push('Ninguna fila tiene cantidad. Escribe las cantidades en la columna «Cantidad».');
  if (aCargar > MAX_FILAS) generales.push(`El archivo trae ${aCargar} materiales con cantidad; el máximo por carga es ${MAX_FILAS}. Divídelo en dos archivos.`);

  return { hoja: hallada.hoja, filas, generales, costosIgnorados };
}

/** Lo que se manda a la base: materiales nuevos y líneas (solo si no hay errores). */
export function armarLote(revision: Revision): Lote {
  const validas = revision.filas.filter((f) => !f.omitida && f.errores.length === 0);
  return {
    nuevos: validas
      .filter((f) => !f.material)
      .map((f) => ({ fila: f.fila, codigo: f.codigo, descripcion: f.descripcion, categoria: f.categoria, unidad_base: f.unidadBase })),
    lineas: validas.map((f) => ({ fila: f.fila, codigo: f.codigo, cantidad: f.cantidad!, unidad: f.unidad, costo_unitario: f.costo })),
  };
}
