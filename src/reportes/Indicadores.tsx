import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { nombreArchivo, type Columna } from '../lib/excel';
import { fmtFecha, fmtNumero, fmtUsd, hoySV } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useProyecto, type Permisos } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Llave, Vacio } from '../ui/Estados';
import { BotonExportar } from './comun';

// -----------------------------------------------------------------------------
// Catálogo de indicadores. Los calcula la base (indicadores_proyecto); aquí solo
// se dice cómo se llaman, cómo se leen y hacia dónde es mejor que se muevan.
// No hay metas: se compara contra el periodo anterior del mismo largo.
// -----------------------------------------------------------------------------

type Area = 'compras' | 'bodega' | 'obra' | 'herramientas' | 'transporte';
type Formato = 'numero' | 'pct' | 'usd' | 'horas' | 'dias';

type Indicador = {
  area: Area;
  clave: string;
  nombre: string;
  formato: Formato;
  /** Cómo se calcula, en una frase. */
  ayuda: string;
  /** Hacia dónde es mejor que vaya. Sin valor: depende del proyecto, no se colorea. */
  mejor?: 'subir' | 'bajar';
  /** Foto del día de hoy: no depende del rango de fechas. */
  alHoy?: boolean;
  /** Monto o dato que solo ve quien tiene «ver costos». */
  costos?: boolean;
};

const AREAS: { valor: Area; nombre: string; detalle: string }[] = [
  { valor: 'compras', nombre: 'Compras', detalle: 'Requisiciones, cotizaciones y compras urgentes' },
  { valor: 'bodega', nombre: 'Bodega', detalle: 'Recepción, existencias y exactitud del inventario' },
  { valor: 'obra', nombre: 'Obra', detalle: 'Consumo, presupuesto, niveles e imprevistos' },
  { valor: 'herramientas', nombre: 'Herramientas', detalle: 'Disponibilidad, préstamos y solicitudes' },
  { valor: 'transporte', nombre: 'Transporte', detalle: 'Recolección y llegada a bodega' },
];

const INDICADORES: Indicador[] = [
  // Compras
  { area: 'compras', clave: 'horas_aprobacion', nombre: 'Tiempo de aprobación', formato: 'horas', mejor: 'bajar',
    ayuda: 'Promedio desde que se envía una requisición hasta que se aprueba o rechaza.' },
  { area: 'compras', clave: 'dias_compra', nombre: 'Tiempo de compra', formato: 'dias', mejor: 'bajar',
    ayuda: 'Promedio desde la aprobación hasta que Compras la marca comprada.' },
  { area: 'compras', clave: 'dias_ciclo', nombre: 'Ciclo completo', formato: 'dias', mejor: 'bajar',
    ayuda: 'Promedio desde el envío de la requisición hasta que se recibe en bodega.' },
  { area: 'compras', clave: 'pct_a_tiempo', nombre: 'Entregas a tiempo', formato: 'pct', mejor: 'subir',
    ayuda: 'Requisiciones recibidas a más tardar en su fecha «necesaria para», entre las que tenían esa fecha.' },
  { area: 'compras', clave: 'atrasadas', nombre: 'Requisiciones atrasadas', formato: 'numero', mejor: 'bajar', alHoy: true,
    ayuda: 'Enviadas, aprobadas o compradas cuya fecha «necesaria para» ya pasó.' },
  { area: 'compras', clave: 'enviadas', nombre: 'Requisiciones enviadas', formato: 'numero',
    ayuda: 'Requisiciones enviadas a aprobación en el periodo.' },
  { area: 'compras', clave: 'pct_rechazo', nombre: 'Requisiciones rechazadas', formato: 'pct',
    ayuda: 'Rechazadas entre las aprobadas o rechazadas en el periodo.' },
  { area: 'compras', clave: 'urgentes', nombre: 'Compras urgentes', formato: 'numero', mejor: 'bajar',
    ayuda: 'Compras en ferretería del periodo (sin las rechazadas).' },
  { area: 'compras', clave: 'pct_urgente', nombre: 'Peso de las compras urgentes', formato: 'pct', mejor: 'bajar', costos: true,
    ayuda: 'Valor de las compras urgentes ÷ valor de todo el material recibido en el periodo.' },
  { area: 'compras', clave: 'recibido_usd', nombre: 'Material recibido', formato: 'usd', costos: true,
    ayuda: 'Valor de entradas y compras urgentes del periodo.' },
  { area: 'compras', clave: 'cotizaciones_promedio', nombre: 'Cotizaciones por compra', formato: 'numero', mejor: 'subir',
    ayuda: 'Promedio de cotizaciones de las requisiciones compradas en el periodo.' },
  { area: 'compras', clave: 'pct_dos_cotizaciones', nombre: 'Compras con 2 o más cotizaciones', formato: 'pct', mejor: 'subir',
    ayuda: 'Requisiciones compradas en el periodo que tenían al menos dos cotizaciones.' },

  // Bodega
  { area: 'bodega', clave: 'pct_recepcion_exacta', nombre: 'Recepciones sin diferencias', formato: 'pct', mejor: 'subir',
    ayuda: 'Entradas del periodo sin faltantes, sobrantes, daños ni material distinto.' },
  { area: 'bodega', clave: 'entradas', nombre: 'Entradas', formato: 'numero', ayuda: 'Material recibido de proveedor en el periodo.' },
  { area: 'bodega', clave: 'salidas', nombre: 'Salidas a obra', formato: 'numero', ayuda: 'Despachos a obra del periodo.' },
  { area: 'bodega', clave: 'devoluciones', nombre: 'Devoluciones de obra', formato: 'numero', ayuda: 'Material que regresó de la obra a bodega.' },
  { area: 'bodega', clave: 'ajustes', nombre: 'Ajustes de inventario', formato: 'numero', mejor: 'bajar',
    ayuda: 'Correcciones por conteo, merma u otra causa. Menos ajustes = inventario más exacto.' },
  { area: 'bodega', clave: 'reversiones', nombre: 'Movimientos anulados', formato: 'numero', mejor: 'bajar',
    ayuda: 'Registros que hubo que revertir por un error.' },
  { area: 'bodega', clave: 'sin_revisar', nombre: 'Entradas por revisar', formato: 'numero', mejor: 'bajar', alHoy: true,
    ayuda: 'Entradas que no coinciden con la orden de compra y nadie ha revisado.' },
  { area: 'bodega', clave: 'bajo_minimo', nombre: 'Materiales bajo mínimo', formato: 'numero', mejor: 'bajar', alHoy: true,
    ayuda: 'Materiales con existencia menor que su mínimo (incluye agotados).' },
  { area: 'bodega', clave: 'agotados', nombre: 'Materiales agotados', formato: 'numero', mejor: 'bajar', alHoy: true,
    ayuda: 'Materiales con mínimo definido y existencia en cero.' },
  { area: 'bodega', clave: 'valor_bodega_usd', nombre: 'Valor en bodega', formato: 'usd', alHoy: true, costos: true,
    ayuda: 'Valor de la existencia actual, al costo promedio.' },
  { area: 'bodega', clave: 'dias_cobertura', nombre: 'Días de cobertura', formato: 'dias', costos: true,
    ayuda: 'Valor en bodega hoy ÷ consumo diario promedio del periodo: cuántos días alcanzaría al mismo ritmo.' },
  { area: 'bodega', clave: 'pct_devolucion', nombre: 'Material devuelto', formato: 'pct', costos: true,
    ayuda: 'Valor devuelto de obra ÷ valor despachado a obra en el periodo.' },
  { area: 'bodega', clave: 'ajustes_usd', nombre: 'Valor neto de ajustes', formato: 'usd', costos: true,
    ayuda: 'Suma de los ajustes del periodo: negativo es material que se perdió o no apareció.' },

  // Obra
  { area: 'obra', clave: 'consumo_usd', nombre: 'Consumo de material', formato: 'usd', costos: true,
    ayuda: 'Salidas a obra menos devoluciones, al costo, en el periodo.' },
  { area: 'obra', clave: 'consumo_diario_usd', nombre: 'Consumo diario promedio', formato: 'usd', costos: true,
    ayuda: 'Consumo del periodo ÷ días del periodo.' },
  { area: 'obra', clave: 'pct_presupuesto', nombre: 'Presupuesto consumido', formato: 'pct', costos: true,
    ayuda: 'Consumo acumulado hasta el final del periodo ÷ presupuesto de material del proyecto.' },
  { area: 'obra', clave: 'pct_salidas_con_nivel', nombre: 'Salidas con nivel o frente', formato: 'pct', mejor: 'subir',
    ayuda: 'Salidas del periodo registradas con su nivel o frente. Sin él no se puede costear por nivel.' },
  { area: 'obra', clave: 'frentes_excedidos', nombre: 'Niveles sobre su monto', formato: 'numero', mejor: 'bajar', alHoy: true, costos: true,
    ayuda: 'Niveles o frentes activos cuyo consumo ya pasó el monto asignado.' },
  { area: 'obra', clave: 'imprevistos_nuevos', nombre: 'Imprevistos registrados', formato: 'numero', mejor: 'bajar', costos: true,
    ayuda: 'Imprevistos con fecha dentro del periodo.' },
  { area: 'obra', clave: 'imprevistos_abiertos', nombre: 'Imprevistos abiertos', formato: 'numero', mejor: 'bajar', alHoy: true, costos: true,
    ayuda: 'Imprevistos que siguen sin resolver ni descartar.' },
  { area: 'obra', clave: 'imprevistos_abiertos_usd', nombre: 'Monto de imprevistos abiertos', formato: 'usd', mejor: 'bajar', alHoy: true, costos: true,
    ayuda: 'Suma del monto estimado de los imprevistos abiertos.' },

  // Herramientas
  { area: 'herramientas', clave: 'pct_operativas', nombre: 'Herramientas operativas', formato: 'pct', mejor: 'subir', alHoy: true,
    ayuda: 'Disponibles o prestadas, entre las asignadas al proyecto (sin las dadas de baja).' },
  { area: 'herramientas', clave: 'pct_uso', nombre: 'Herramientas en uso', formato: 'pct', alHoy: true,
    ayuda: 'Prestadas ÷ operativas.' },
  { area: 'herramientas', clave: 'vencidos', nombre: 'Préstamos vencidos', formato: 'numero', mejor: 'bajar', alHoy: true,
    ayuda: 'Préstamos sin devolver cuya fecha de devolución ya pasó.' },
  { area: 'herramientas', clave: 'fuera_de_servicio', nombre: 'Fuera de servicio', formato: 'numero', mejor: 'bajar', alHoy: true,
    ayuda: 'En mantenimiento, dañadas o extraviadas.' },
  { area: 'herramientas', clave: 'pct_devueltas_a_tiempo', nombre: 'Devoluciones a tiempo', formato: 'pct', mejor: 'subir',
    ayuda: 'Devueltas a más tardar en su fecha, entre las que tenían fecha.' },
  { area: 'herramientas', clave: 'devueltas_con_problema', nombre: 'Devueltas dañadas o extraviadas', formato: 'numero', mejor: 'bajar',
    ayuda: 'Devoluciones del periodo con condición dañada o extraviada.' },
  { area: 'herramientas', clave: 'dias_prestamo', nombre: 'Duración de los préstamos', formato: 'dias',
    ayuda: 'Promedio de días prestada, de los préstamos devueltos en el periodo.' },
  { area: 'herramientas', clave: 'prestamos_nuevos', nombre: 'Préstamos entregados', formato: 'numero',
    ayuda: 'Préstamos entregados en el periodo.' },
  { area: 'herramientas', clave: 'horas_atencion', nombre: 'Tiempo de atención de solicitudes', formato: 'horas', mejor: 'bajar',
    ayuda: 'Promedio desde que se pide una herramienta hasta que se despacha o rechaza.' },
  { area: 'herramientas', clave: 'solicitudes_pendientes', nombre: 'Solicitudes pendientes', formato: 'numero', mejor: 'bajar', alHoy: true,
    ayuda: 'Solicitudes de herramienta que nadie ha atendido.' },

  // Transporte
  { area: 'transporte', clave: 'dias_compra_a_recoleccion', nombre: 'De la compra a la recolección', formato: 'dias', mejor: 'bajar',
    ayuda: 'Promedio desde que la requisición se marca comprada hasta la primera recolección.' },
  { area: 'transporte', clave: 'horas_recoleccion_a_recepcion', nombre: 'De la recolección a bodega', formato: 'horas', mejor: 'bajar',
    ayuda: 'Promedio desde la primera recolección hasta que se recibe en bodega.' },
  { area: 'transporte', clave: 'recolecciones', nombre: 'Recolecciones', formato: 'numero',
    ayuda: 'Recolecciones registradas en el periodo.' },
  { area: 'transporte', clave: 'por_recoger', nombre: 'Compras por recoger', formato: 'numero', mejor: 'bajar', alHoy: true,
    ayuda: 'Requisiciones compradas sin ninguna recolección registrada.' },
];

/** Área que se muestra primero según el rol (todas para gerencia, lectura y administración). */
function areaDelRol(p: Permisos): Area | 'todas' {
  if (p.esAdmin) return 'todas';
  switch (p.rol) {
    case 'compras': return 'compras';
    case 'bodeguero': return 'bodega';
    case 'residente': return 'obra';
    case 'tecnico': return 'herramientas';
    default: return 'todas';
  }
}

// -----------------------------------------------------------------------------
// Fechas
// -----------------------------------------------------------------------------
const ISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' });
const sumarDias = (f: string, d: number) => ISO.format(new Date(Date.parse(`${f}T00:00:00Z`) + d * 86_400_000));
const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000) + 1;

type Rango = '7' | '30' | '90' | 'mes' | 'otro';
const RANGOS: { valor: Rango; nombre: string }[] = [
  { valor: '7', nombre: '7 días' }, { valor: '30', nombre: '30 días' }, { valor: '90', nombre: '90 días' },
  { valor: 'mes', nombre: 'Este mes' }, { valor: 'otro', nombre: 'Otras fechas' },
];

// -----------------------------------------------------------------------------
// Datos
// -----------------------------------------------------------------------------
type Resultado = {
  ve_costos: boolean;
} & Record<Area, Record<string, number | null>>;

async function pedir(proyecto: string, desde: string, hasta: string): Promise<Resultado> {
  const { data, error } = await supabase.rpc('indicadores_proyecto', { p_proyecto: proyecto, p_desde: desde, p_hasta: hasta });
  if (error) throw error;
  return data as unknown as Resultado;
}

function valorDe(r: Resultado | undefined, i: Indicador): number | null | undefined {
  const area = r?.[i.area];
  if (!area || !(i.clave in area)) return undefined; // no lo puede ver
  const v = area[i.clave];
  return v == null ? null : Number(v);
}

function fmt(v: number | null | undefined, f: Formato): string {
  if (v == null) return '—';
  switch (f) {
    case 'usd': return fmtUsd(v);
    case 'pct': return `${fmtNumero(v)} %`;
    case 'horas': return v < 48 ? `${fmtNumero(v)} h` : `${fmtNumero(Math.round(v / 2.4) / 10)} días`;
    case 'dias': return `${fmtNumero(v)} ${v === 1 ? 'día' : 'días'}`;
    default: return fmtNumero(v);
  }
}

/** Cambio contra el periodo anterior: ▲/▼ y si es para bien (según hacia dónde es mejor). */
function Cambio({ i, actual, anterior }: { i: Indicador; actual: number | null | undefined; anterior: number | null | undefined }) {
  if (i.alHoy) return <span className="text-xs text-tenue">Al día de hoy</span>;
  if (anterior == null) return <span className="text-xs text-tenue">Antes: sin datos</span>;
  const dif = actual == null ? 0 : actual - anterior;
  const igual = actual == null || Math.abs(dif) < 1e-9;
  const bien = igual || !i.mejor ? null : (dif > 0) === (i.mejor === 'subir');
  const color = bien == null ? 'text-tenue' : bien ? 'text-ok' : 'text-error';
  const flecha = igual ? '=' : dif > 0 ? '▲' : '▼';
  const texto = igual ? 'Igual que antes' : bien == null ? (dif > 0 ? 'Subió' : 'Bajó') : bien ? 'Mejor que antes' : 'Peor que antes';
  return (
    <span className="text-xs">
      <span className={`font-semibold ${color}`}>
        <span aria-hidden="true">{flecha} </span>{texto}
      </span>
      <span className="text-tenue"> · antes {fmt(anterior, i.formato)}</span>
    </span>
  );
}

/** Periodos que dibuja la tendencia (el actual y los anteriores del mismo largo). */
const PERIODOS = 6;

type Punto = { etiqueta: string; valor: number | null | undefined };

/**
 * Barras de los últimos periodos, del más viejo (izquierda) al actual (derecha, en color).
 * Una sola serie: sin leyenda. Cada barra dice su valor al pasar el cursor, y el
 * resumen completo va en el aria-label para lectores de pantalla.
 */
function Tendencia({ puntos, formato }: { puntos: Punto[]; formato: Formato }) {
  const nums = puntos.map((p) => (p.valor == null ? null : p.valor));
  if (nums.every((v) => v == null)) return null;
  const ANCHO = 120, ALTO = 40, BARRA = 16, HUECO = (ANCHO - BARRA * PERIODOS) / (PERIODOS - 1);
  const max = Math.max(0, ...nums.map((v) => v ?? 0));
  const min = Math.min(0, ...nums.map((v) => v ?? 0));
  const rango = max - min || 1;
  const escala = (ALTO - 4) / rango;
  const cero = 2 + max * escala;
  const resumen = puntos.map((p) => `${p.etiqueta}: ${fmt(p.valor, formato)}`).join('; ');
  return (
    <div className="grid w-full max-w-48 gap-0.5">
    <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} className="h-10 w-full" role="img" aria-label={`Tendencia, del periodo más antiguo al actual. ${resumen}`}>
      <line x1="0" x2={ANCHO} y1={cero} y2={cero} stroke="var(--color-linea)" strokeWidth="1" />
      {puntos.map((p, k) => {
        const x = k * (BARRA + HUECO);
        const esActual = k === puntos.length - 1;
        const v = p.valor;
        if (v == null) {
          return <rect key={k} x={x + 4} y={cero - 0.5} width={BARRA - 8} height="1" fill="var(--color-tenue)"><title>{`${p.etiqueta}: sin datos`}</title></rect>;
        }
        const alto = Math.max(Math.abs(v) * escala, v === 0 ? 0 : 1.5);
        return (
          <g key={k}>
            <rect x={x} y={v >= 0 ? cero - alto : cero} width={BARRA} height={Math.max(alto, 0.01)} rx="2"
              fill={esActual ? 'var(--color-acento)' : 'var(--color-tenue)'} fillOpacity={esActual ? 1 : 0.35} />
            {/* Zona para el cursor más grande que la barra. */}
            <rect x={x - HUECO / 2} y="0" width={BARRA + HUECO} height={ALTO} fill="transparent">
              <title>{`${p.etiqueta}: ${fmt(v, formato)}`}</title>
            </rect>
          </g>
        );
      })}
    </svg>
    <div className="flex justify-between text-[10px] leading-none text-tenue" aria-hidden="true"><span>Antes</span><span>Actual</span></div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Pantalla
// -----------------------------------------------------------------------------
export function RepIndicadores() {
  const proyecto = useProyecto();
  const hoy = hoySV();
  const [rango, setRango] = useState<Rango>('30');
  const [otroDesde, setOtroDesde] = useState(() => sumarDias(hoy, -29));
  const [otroHasta, setOtroHasta] = useState(hoy);
  const [area, setArea] = useState<Area | 'todas'>(() => areaDelRol(proyecto.permisos));

  const [desde, hasta] =
    rango === 'otro' ? [otroDesde, otroHasta]
      : rango === 'mes' ? [`${hoy.slice(0, 8)}01`, hoy]
        : [sumarDias(hoy, 1 - Number(rango)), hoy];
  const valido = !!desde && !!hasta && desde <= hasta;
  const dias = valido ? diasEntre(desde, hasta) : 0;
  // Periodos del mismo largo hacia atrás: [0] es el elegido, [1] el anterior…
  const periodos = Array.from({ length: PERIODOS }, (_, k) => (valido
    ? { desde: sumarDias(desde, -k * dias), hasta: sumarDias(hasta, -k * dias) }
    : { desde: hoy, hasta: hoy }));
  const antesDesde = periodos[1]!.desde;
  const antesHasta = periodos[1]!.hasta;
  const etiqueta = (k: number) => {
    const p = periodos[k]!;
    return dias === 1 ? fmtFecha(p.desde) : `${fmtFecha(p.desde)} a ${fmtFecha(p.hasta)}`;
  };

  useCambiosEnVivo(proyecto.id,
    ['movimientos', 'requisiciones', 'compras_urgentes', 'herramientas', 'solicitudes_herramienta', 'recolecciones', 'entrada_diferencias', 'revisiones_entrada', 'imprevistos', 'frente_montos'],
    [['reportes', proyecto.id, 'indicadores']]);

  const consultas = useQueries({
    queries: periodos.map((p) => ({
      queryKey: ['reportes', proyecto.id, 'indicadores', p.desde, p.hasta],
      enabled: valido,
      queryFn: () => pedir(proyecto.id, p.desde, p.hasta),
    })),
  });
  const actual = consultas[0]!;
  const anterior = consultas[1]!;
  /** Valores del indicador del periodo más antiguo al actual. */
  const serie = (i: Indicador): Punto[] =>
    periodos.map((_, k) => ({ etiqueta: etiqueta(k), valor: consultas[k]!.data ? valorDe(consultas[k]!.data, i) : undefined })).reverse();

  const visibles = INDICADORES.filter((i) => (area === 'todas' || i.area === area) && valorDe(actual.data, i) !== undefined);
  const areasVisibles = AREAS.filter((a) => visibles.some((i) => i.area === a.valor));

  type FilaExcel = Indicador & { valor: number | null | undefined; antes: number | null | undefined };
  const filasExcel: FilaExcel[] = visibles.map((i) => ({ ...i, valor: valorDe(actual.data, i), antes: valorDe(anterior.data, i) }));
  const unidad = (f: Formato) => ({ usd: 'USD', pct: '%', horas: 'horas', dias: 'días', numero: '' })[f];
  const columnas: Columna<FilaExcel>[] = [
    { titulo: 'Área', valor: (f) => AREAS.find((a) => a.valor === f.area)!.nombre, ancho: 14 },
    { titulo: 'Indicador', valor: (f) => f.nombre, ancho: 34 },
    { titulo: 'Valor', valor: (f) => f.valor, formato: 'cantidad', ancho: 14 },
    { titulo: 'Unidad', valor: (f) => unidad(f.formato), ancho: 8 },
    { titulo: 'Periodo anterior', valor: (f) => (f.alHoy ? 'Al día de hoy' : f.antes), formato: 'cantidad', ancho: 16 },
    { titulo: 'Es mejor que', valor: (f) => (f.mejor === 'subir' ? 'Suba' : f.mejor === 'bajar' ? 'Baje' : null), ancho: 13 },
    { titulo: 'Cómo se calcula', valor: (f) => f.ayuda, ancho: 70 },
  ];
  // Segunda hoja: la tendencia (sin los indicadores «al día de hoy», que no cambian con el rango).
  const filasTendencia = filasExcel.filter((f) => !f.alHoy);
  const columnasTendencia: Columna<FilaExcel>[] = [
    { titulo: 'Área', valor: (f) => AREAS.find((a) => a.valor === f.area)!.nombre, ancho: 14 },
    { titulo: 'Indicador', valor: (f) => f.nombre, ancho: 34 },
    { titulo: 'Unidad', valor: (f) => unidad(f.formato), ancho: 8 },
    ...periodos.map((_, j) => {
      const k = PERIODOS - 1 - j; // del más antiguo al actual
      return { titulo: etiqueta(k), valor: (f: FilaExcel) => valorDe(consultas[k]!.data, f) ?? null, formato: 'cantidad' as const, ancho: 24 };
    }),
  ];

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-2">
          <div className="fila-chips" role="group" aria-label="Periodo">
            {RANGOS.map((r) => (
              <button key={r.valor} type="button" aria-pressed={rango === r.valor}
                className={`chip shrink-0 ${rango === r.valor ? 'chip-activo' : ''}`} onClick={() => setRango(r.valor)}>{r.nombre}</button>
            ))}
          </div>
          {rango === 'otro' && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid gap-1">
                <span className="etiqueta">Desde</span>
                <input type="date" className="campo w-auto" value={otroDesde} max={otroHasta || undefined} onChange={(e) => setOtroDesde(e.target.value)} />
              </label>
              <label className="grid gap-1">
                <span className="etiqueta">Hasta</span>
                <input type="date" className="campo w-auto" value={otroHasta} min={otroDesde || undefined} max={hoy} onChange={(e) => setOtroHasta(e.target.value)} />
              </label>
            </div>
          )}
        </div>
        <BotonExportar
          deshabilitado={!actual.data}
          archivo={() => nombreArchivo('indicadores', proyecto.codigo, desde, 'a', hasta)}
          hojas={() => [{
            nombre: 'Indicadores', columnas, filas: filasExcel,
            notas: [
              `Indicadores · ${proyecto.codigo} · ${proyecto.nombre}`,
              `Del ${fmtFecha(desde)} al ${fmtFecha(hasta)} (${dias} días). Periodo anterior: del ${fmtFecha(antesDesde)} al ${fmtFecha(antesHasta)}.`,
            ],
          }, {
            nombre: 'Tendencia', columnas: columnasTendencia, filas: filasTendencia,
            notas: [`Tendencia · ${proyecto.codigo} · últimos ${PERIODOS} periodos de ${dias} días`],
          }]}
        />
      </div>

      <div className="fila-chips" role="group" aria-label="Área">
        <button type="button" aria-pressed={area === 'todas'} className={`chip shrink-0 ${area === 'todas' ? 'chip-activo' : ''}`} onClick={() => setArea('todas')}>Todas</button>
        {AREAS.map((a) => (
          <button key={a.valor} type="button" aria-pressed={area === a.valor}
            className={`chip shrink-0 ${area === a.valor ? 'chip-activo' : ''}`} onClick={() => setArea(a.valor)}>{a.nombre}</button>
        ))}
      </div>

      {!valido ? <Vacio titulo="Revisa las fechas">«Desde» no puede ser después de «Hasta».</Vacio>
        : actual.isPending ? <Cargando />
          : actual.isError ? <ErrorDeCarga error={actual.error} reintentar={() => void actual.refetch()} />
            : (
              <>
                <p className="text-sm text-tenue">
                  Del {fmtFecha(desde)} al {fmtFecha(hasta)} ({fmtNumero(dias)} {dias === 1 ? 'día' : 'días'}), comparado con los {fmtNumero(dias)} días anteriores.
                  {' '}Las barras muestran los últimos {PERIODOS} periodos del mismo largo; la de color es el actual.
                  {' '}El color del texto solo dice si el número mejoró o empeoró: no hay metas fijas.
                  {!actual.data.ve_costos && ' Los montos aparecen con el permiso «ver costos».'}
                </p>
                {areasVisibles.length === 0 && <Vacio titulo="Sin indicadores para mostrar" />}
                {areasVisibles.map((a) => (
                  <section key={a.valor} className="grid gap-2" aria-labelledby={`kpi-${a.valor}`}>
                    <div>
                      <h2 id={`kpi-${a.valor}`} className="font-semibold">{a.nombre}</h2>
                      <p className="text-xs text-tenue">{a.detalle}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-4">
                      {visibles.filter((i) => i.area === a.valor).map((i) => {
                        const v = valorDe(actual.data, i);
                        return (
                          <article key={i.clave} className="tarjeta grid content-start gap-1 p-3">
                            <h3 className="text-sm font-semibold leading-tight">{i.nombre} {i.costos && <Llave />}</h3>
                            <p className="num font-mono text-xl font-bold sm:text-2xl">{fmt(v, i.formato)}</p>
                            {v == null && !i.alHoy
                              ? <span className="text-xs text-tenue">Sin datos en el periodo</span>
                              : <Cambio i={i} actual={v} anterior={anterior.data ? valorDe(anterior.data, i) : undefined} />}
                            {!i.alHoy && <Tendencia puntos={serie(i)} formato={i.formato} />}
                            <p className="hidden text-xs text-tenue sm:block">{i.ayuda}</p>
                            <details className="text-xs text-tenue sm:hidden">
                              <summary className="cursor-pointer">Cómo se calcula</summary>
                              {i.ayuda}
                            </details>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </>
            )}
    </section>
  );
}
