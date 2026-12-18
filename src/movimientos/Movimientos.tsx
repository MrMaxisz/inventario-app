import { useState } from 'react';
import { Link } from 'react-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { supabase, type Enums } from '../lib/supabase';
import { fmtFechaHora, hoySV, nombreTipoMovimiento } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useProyecto } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { revertidos } from './usePorRevisar';

const POR_PAGINA = 40;

type Filtro = 'todos' | 'entradas' | 'salidas' | 'ajustes' | 'por-revisar';

const FILTROS: { valor: Filtro; nombre: string; tipos?: Enums['tipo_movimiento'][] }[] = [
  { valor: 'todos', nombre: 'Todos' },
  { valor: 'entradas', nombre: 'Entradas', tipos: ['entrada', 'carga_inicial', 'compra_urgente'] },
  { valor: 'salidas', nombre: 'Salidas', tipos: ['salida', 'devolucion', 'traslado'] },
  { valor: 'ajustes', nombre: 'Ajustes y reversiones', tipos: ['ajuste', 'reversion'] },
  { valor: 'por-revisar', nombre: 'Por revisar' },
];

/** Inicio del día en El Salvador (UTC−6, sin horario de verano). */
const inicioDia = (fecha: string) => `${fecha}T00:00:00-06:00`;
const finDia = (fecha: string) => `${fecha}T23:59:59.999-06:00`;

export const numeroMovimiento = (n: number) => `#${n}`;

/** Resta días a una fecha AAAA-MM-DD (sin depender de la zona horaria del teléfono). */
function restarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

/** Atajos de fecha: ahorran abrir el calendario del teléfono. */
function rangosRapidos(): { nombre: string; desde: string; hasta: string }[] {
  const hoy = hoySV();
  return [
    { nombre: 'Hoy', desde: hoy, hasta: hoy },
    { nombre: 'Ayer', desde: restarDias(hoy, 1), hasta: restarDias(hoy, 1) },
    { nombre: 'Últimos 7 días', desde: restarDias(hoy, 6), hasta: hoy },
    { nombre: 'Este mes', desde: `${hoy.slice(0, 8)}01`, hasta: hoy },
  ];
}

/** Una relación uno a uno puede llegar como objeto o como lista de un elemento. */
export function uno<T>(x: T | T[] | null | undefined): T | null {
  if (Array.isArray(x)) return x[0] ?? null;
  return x ?? null;
}

export function Movimientos() {
  const proyecto = useProyecto();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const base = ['movimientos', proyecto.id];
  useCambiosEnVivo(proyecto.id, ['movimientos', 'revisiones_entrada'], [base]);

  const consulta = useInfiniteQuery({
    queryKey: [...base, 'lista', filtro, desde, hasta],
    initialPageParam: 0,
    queryFn: async ({ pageParam }: { pageParam: number }) => {
      let q = supabase
        .from('movimientos')
        .select(`id, numero, fecha, tipo, documento_tipo, documento_numero, numero_oc, destino, motivo,
          persona_nombre, requiere_revision, movimiento_revertido_id,
          proveedor:proveedores(nombre),
          registrado:perfiles!movimientos_registrado_por_fkey(nombre),
          persona:perfiles!movimientos_persona_usuario_id_fkey(nombre),
          revision:revisiones_entrada(movimiento_id),
          lineas:movimiento_lineas(count)`)
        .eq('proyecto_id', proyecto.id)
        .order('fecha', { ascending: false })
        .order('numero', { ascending: false })
        .range(pageParam, pageParam + POR_PAGINA - 1);
      const tipos = FILTROS.find((f) => f.valor === filtro)?.tipos;
      if (tipos) q = q.in('tipo', tipos);
      if (filtro === 'por-revisar') q = q.eq('requiere_revision', true).is('revision', null);
      if (desde) q = q.gte('fecha', inicioDia(desde));
      if (hasta) q = q.lte('fecha', finDia(hasta));
      const { data, error } = await q;
      if (error) throw error;
      // Una entrada revertida ya no queda «por revisar».
      const anulados = await revertidos(data.filter((f) => f.requiere_revision && !uno(f.revision)).map((f) => f.id));
      const filas = data.map((f) => ({ ...f, porRevisar: f.requiere_revision && !uno(f.revision) && !anulados.has(f.id) }));
      return { filas: filtro === 'por-revisar' ? filas.filter((f) => f.porRevisar) : filas, leidas: data.length };
    },
    // Va después de queryFn para que TypeScript deduzca el tipo de cada página.
    getNextPageParam: (ultima, todas) => (ultima.leidas < POR_PAGINA ? undefined : todas.length * POR_PAGINA),
  });

  const filas = consulta.data?.pages.flatMap((p) => p.filas) ?? [];

  function resumen(f: (typeof filas)[number]): string {
    const persona = f.persona?.nombre ?? f.persona_nombre;
    const doc = f.documento_numero ? `${(f.documento_tipo ?? '').toUpperCase()} ${f.documento_numero}`.trim() : f.numero_oc ? `OC ${f.numero_oc}` : null;
    const partes =
      f.tipo === 'entrada' || f.tipo === 'compra_urgente'
        ? [doc, f.proveedor?.nombre]
        : f.tipo === 'salida' || f.tipo === 'devolucion'
          ? [persona && `${f.tipo === 'salida' ? 'retiró' : 'devolvió'} ${persona}`, f.destino]
          : f.tipo === 'traslado'
            ? [f.destino && `a ${f.destino}`, f.motivo]
            : [f.motivo];
    return partes.filter(Boolean).join(' · ') || '—';
  }

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">Movimientos</h1>
        <p className="text-sm text-tenue">Todo lo que entró y salió de la bodega del proyecto. Nada se borra: los errores se corrigen con una reversión.</p>
      </div>

      <div className="grid gap-3">
        <div className="fila-chips" role="group" aria-label="Tipo de movimiento">
          {FILTROS.map((f) => (
            <button key={f.valor} className={`chip ${filtro === f.valor ? 'chip-activo' : ''}`} onClick={() => setFiltro(f.valor)}>{f.nombre}</button>
          ))}
        </div>
        <div className="fila-chips" role="group" aria-label="Periodo">
          {rangosRapidos().map((r) => {
            const activo = desde === r.desde && hasta === r.hasta;
            return (
              <button key={r.nombre} className={`chip ${activo ? 'chip-activo' : ''}`} aria-pressed={activo}
                onClick={() => { if (activo) { setDesde(''); setHasta(''); } else { setDesde(r.desde); setHasta(r.hasta); } }}>
                {r.nombre}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap">
          <label className="grid gap-1">
            <span className="etiqueta">Desde</span>
            <input type="date" className="campo sm:w-auto" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Hasta</span>
            <input type="date" className="campo sm:w-auto" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} />
          </label>
          {(desde || hasta) && <button className="boton col-span-2 border-linea sm:col-span-1" onClick={() => { setDesde(''); setHasta(''); }}>Quitar fechas</button>}
        </div>
      </div>

      {consulta.isPending ? (
        <Cargando />
      ) : consulta.isError ? (
        <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />
      ) : filas.length === 0 ? (
        <Vacio titulo={filtro === 'por-revisar' ? 'No hay entradas por revisar' : 'No hay movimientos con estos filtros'}>
          {filtro === 'por-revisar' ? 'Todas las entradas con diferencias ya fueron revisadas o revertidas.' : 'Prueba con otro tipo o rango de fechas.'}
        </Vacio>
      ) : (
        <>
          <ul className="tarjeta divide-y divide-linea">
            {filas.map((f) => {
              const porRevisar = f.porRevisar;
              const nLineas = f.lineas[0]?.count ?? 0;
              return (
                <li key={f.id}>
                  <Link to={f.id} className="grid gap-0.5 px-3 py-2.5 hover:bg-suave active:bg-suave md:grid-cols-[5rem_10rem_9rem_minmax(0,1fr)_auto] md:items-center md:gap-3">
                    <span className="hidden font-mono text-sm text-tenue md:block">{numeroMovimiento(f.numero)}</span>
                    <span className="hidden text-sm text-tenue md:block">{fmtFechaHora(f.fecha)}</span>
                    <span className="flex items-center justify-between gap-2 md:block">
                      <b>{nombreTipoMovimiento(f.tipo)} <span className="font-mono text-sm font-normal text-tenue md:hidden">{numeroMovimiento(f.numero)}</span></b>
                      <span className="md:hidden">{porRevisar && <Pill tipo="alerta">Por revisar</Pill>}</span>
                    </span>
                    <span className="min-w-0 line-clamp-2 text-sm text-tenue">
                      <span className="md:hidden">{fmtFechaHora(f.fecha)} · </span>
                      {resumen(f)} · {nLineas} {nLineas === 1 ? 'material' : 'materiales'}
                      <span className="hidden md:inline"> · {f.registrado?.nombre}</span>
                    </span>
                    <span className="hidden md:block">{porRevisar && <Pill tipo="alerta">Por revisar</Pill>}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {consulta.hasNextPage && (
            <button className="boton justify-self-center" onClick={() => void consulta.fetchNextPage()} disabled={consulta.isFetchingNextPage}>
              {consulta.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
