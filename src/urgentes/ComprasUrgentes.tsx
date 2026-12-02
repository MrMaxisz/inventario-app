import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { supabase, type Enums } from '../lib/supabase';
import { fmtFecha, fmtUsd } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useProyecto, type ProyectoActual } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';

type Estado = Enums['estado_compra_urgente'];
type Filtro = 'pendientes' | 'aceptadas' | 'rechazadas' | 'todas';

const FILTROS: { valor: Filtro; nombre: string; estados?: Estado[] }[] = [
  { valor: 'pendientes', nombre: 'Pendientes', estados: ['pendiente'] },
  { valor: 'aceptadas', nombre: 'Confirmadas', estados: ['confirmada', 'aprobada'] },
  { valor: 'rechazadas', nombre: 'Rechazadas', estados: ['rechazada'] },
  { valor: 'todas', nombre: 'Todas' },
];

export function PillEstadoCompra({ estado }: { estado: Estado }) {
  if (estado === 'pendiente') return <Pill tipo="alerta">Pendiente</Pill>;
  if (estado === 'rechazada') return <Pill tipo="error">Rechazada</Pill>;
  return <Pill tipo="ok">{estado === 'aprobada' ? 'Aprobada' : 'Confirmada'}</Pill>;
}

/** Quién puede confirmar o aprobar (sin contar la regla de «no la propia compra»). */
export function puedeDecidirCompras(p: ProyectoActual): boolean {
  return p.estado === 'activo' && (p.permisos.esAdmin || p.permisos.rol === 'gerente' || p.permisos.bodega);
}

export const numeroCompra = (n: number) => `#${n}`;

/** Compras urgentes pendientes que la persona puede decidir (no cuenta las suyas). */
export function useComprasPorDecidir(proyecto: ProyectoActual | undefined, usuarioId: string | undefined) {
  const activo = !!proyecto && puedeDecidirCompras(proyecto) && !!usuarioId;
  const clave = ['urgentes', proyecto?.id, 'por-decidir', usuarioId];
  useCambiosEnVivo(activo ? proyecto.id : undefined, ['compras_urgentes'], [clave]);
  return useQuery({
    queryKey: clave,
    enabled: activo,
    queryFn: async () => {
      let q = supabase.from('compras_urgentes').select('id', { count: 'exact', head: true }).eq('proyecto_id', proyecto!.id).eq('estado', 'pendiente');
      if (!proyecto!.permisos.esAdmin) q = q.neq('comprado_por', usuarioId!);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export function ComprasUrgentes() {
  const proyecto = useProyecto();
  const [filtro, setFiltro] = useState<Filtro>('pendientes');
  const base = ['urgentes', proyecto.id];
  useCambiosEnVivo(proyecto.id, ['compras_urgentes'], [base]);

  const consulta = useQuery({
    queryKey: [...base, 'lista'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('compras_urgentes')
        .select(`id, numero, estado, fecha_compra, registrado_en, motivo, total_usd, proveedor_texto,
          proveedor:proveedores(nombre),
          comprador:perfiles!compras_urgentes_comprado_por_fkey(nombre)`)
        .eq('proyecto_id', proyecto.id)
        .order('registrado_en', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

  const todas = consulta.data ?? [];
  const estados = FILTROS.find((f) => f.valor === filtro)?.estados;
  const filas = estados ? todas.filter((c) => estados.includes(c.estado)) : todas;
  const pendientes = todas.filter((c) => c.estado === 'pendiente').length;
  const puedeRegistrar = proyecto.permisos.comprasUrgentes && proyecto.estado === 'activo';

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Compras urgentes</h1>
          <p className="text-sm text-tenue">Compras de emergencia en ferretería. Suman al inventario solo cuando bodega las confirma o el gerente las aprueba.</p>
        </div>
        {puedeRegistrar && <Link to={`/p/${proyecto.id}/registrar/compra-urgente`} className="boton-principal">＋ Registrar compra urgente</Link>}
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Estado">
        {FILTROS.map((f) => (
          <button key={f.valor} className={`chip ${filtro === f.valor ? 'chip-activo' : ''}`} onClick={() => setFiltro(f.valor)}>
            {f.nombre}{f.valor === 'pendientes' && consulta.data ? ` (${pendientes})` : ''}
          </button>
        ))}
      </div>

      {consulta.isPending ? (
        <Cargando />
      ) : consulta.isError ? (
        <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />
      ) : filas.length === 0 ? (
        <Vacio titulo={filtro === 'pendientes' ? 'No hay compras pendientes' : 'No hay compras con este filtro'}>
          {filtro === 'pendientes' ? 'Todas las compras urgentes ya fueron confirmadas o rechazadas.' : 'Prueba con otro estado.'}
        </Vacio>
      ) : (
        <ul className="tarjeta divide-y divide-linea">
          {filas.map((c) => (
            <li key={c.id}>
              <Link to={c.id} className="grid gap-0.5 px-3 py-2.5 hover:bg-suave active:bg-suave md:grid-cols-[4rem_7rem_minmax(0,1fr)_7rem_7rem] md:items-center md:gap-3">
                <span className="hidden font-mono text-sm text-tenue md:block">{numeroCompra(c.numero)}</span>
                <span className="hidden text-sm text-tenue md:block">{fmtFecha(c.fecha_compra)}</span>
                <span className="min-w-0">
                  <span className="flex items-center justify-between gap-2">
                    <b className="truncate">{c.proveedor?.nombre ?? c.proveedor_texto} <span className="font-mono text-sm font-normal text-tenue md:hidden">{numeroCompra(c.numero)}</span></b>
                    <span className="md:hidden"><PillEstadoCompra estado={c.estado} /></span>
                  </span>
                  <span className="block truncate text-sm text-tenue">
                    <span className="md:hidden">{fmtFecha(c.fecha_compra)} · </span>Compró {c.comprador?.nombre} · {c.motivo}
                  </span>
                </span>
                <span className="num text-sm md:text-right md:text-base">
                  <span className="md:hidden text-tenue">Total </span>{fmtUsd(Number(c.total_usd))}
                </span>
                <span className="hidden md:block md:text-right"><PillEstadoCompra estado={c.estado} /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
