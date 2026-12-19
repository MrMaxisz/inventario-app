// Presupuesto por partidas: datos y permisos (solo deciden qué se muestra; la base vuelve a validar).
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type { Database } from '../lib/database.types';
import type { ProyectoActual } from '../proyectos/proyecto';

export type Partida = { id: string; codigo: string | null; nombre: string };

export type EstadoPartida = {
  partida_id: string | null;
  codigo: string | null;
  nombre: string;
  materiales_usd: number;
  mano_obra_usd: number;
  indirectos_usd: number;
  ejecutado_usd: number;
  comprometido_usd: number;
  lineas_sin_precio: number;
};

/** Editan el presupuesto: admin, o el supervisor general con «ver costos», en un proyecto activo. */
export const puedeEditarPresupuesto = (p: ProyectoActual) =>
  p.estado === 'activo' && (p.permisos.esAdmin || (p.permisos.rol === 'gerente' && p.permisos.verCostos));

/** Cambian la partida de una requisición, compra urgente o entrada: admin, supervisor general o Compras. */
export const puedeAsignarPartida = (p: ProyectoActual) =>
  p.estado === 'activo' && (p.permisos.esAdmin || p.permisos.rol === 'gerente' || p.permisos.rol === 'compras');

export const etiquetaPartida = (p: Pick<Partida, 'codigo' | 'nombre'>) => (p.codigo ? `${p.codigo} · ${p.nombre}` : p.nombre);

const ordenar = (a: Partida, b: Partida) =>
  (a.codigo ?? '￿').localeCompare(b.codigo ?? '￿', 'es', { numeric: true }) || a.nombre.localeCompare(b.nombre, 'es');

/** Partidas del proyecto (solo nombres: las ve todo el equipo). */
export function usePartidas(proyectoId: string) {
  return useQuery({
    queryKey: ['presupuesto', proyectoId, 'partidas'],
    queryFn: async (): Promise<Partida[]> => {
      const { data, error } = await supabase.from('partidas').select('id, codigo, nombre').eq('proyecto_id', proyectoId);
      if (error) throw error;
      return data.sort(ordenar);
    },
  });
}

/** Montos, ejecutado y comprometido de cada partida (solo con «ver costos»). */
export function useEstadoPartidas(proyectoId: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['presupuesto', proyectoId, 'estado'],
    enabled: habilitado,
    queryFn: async (): Promise<EstadoPartida[]> => {
      const { data, error } = await supabase.rpc('estado_partidas', { p_proyecto: proyectoId });
      if (error) throw error;
      return (data ?? []).map((f) => ({
        ...f,
        materiales_usd: Number(f.materiales_usd),
        mano_obra_usd: Number(f.mano_obra_usd),
        indirectos_usd: Number(f.indirectos_usd),
        ejecutado_usd: Number(f.ejecutado_usd),
        comprometido_usd: Number(f.comprometido_usd),
        lineas_sin_precio: Number(f.lineas_sin_precio),
      }));
    },
  });
}

type FilaPresupuestoFrente = Database['public']['Functions']['estado_presupuesto_frentes']['Returns'][number];
export type EstadoPresupuestoFrente = Omit<FilaPresupuestoFrente, 'frente_id' | 'tipo' | 'orden' | 'activo'> & {
  frente_id: string | null;
  tipo: string | null;
  orden: number | null;
  activo: boolean | null;
};

export function useEstadoPresupuestoFrentes(proyectoId: string) {
  return useQuery({
    queryKey: ['presupuesto', proyectoId, 'frentes'],
    queryFn: async (): Promise<EstadoPresupuestoFrente[]> => {
      const { data, error } = await supabase.rpc('estado_presupuesto_frentes', { p_proyecto: proyectoId });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export async function guardarMontoFrente(proyectoId: string, frenteId: string, materiales: number) {
  const { error } = await supabase.from('frente_montos').upsert({
    frente_id: frenteId, proyecto_id: proyectoId, materiales_usd: materiales,
  });
  if (error) throw error;
}

/** Disponible de materiales (puede ser negativo: excedida). */
export const disponible = (e: EstadoPartida) => e.materiales_usd - e.ejecutado_usd - e.comprometido_usd;

/** Uso de materiales en %, o null si la partida no tiene monto de materiales. */
export const usoPct = (e: EstadoPartida) =>
  e.materiales_usd > 0 ? ((e.ejecutado_usd + e.comprometido_usd) / e.materiales_usd) * 100 : null;

export type Semaforo = 'excedida' | 'por_agotarse' | 'ok' | 'sin_monto';
export function semaforo(e: EstadoPartida): Semaforo {
  if (e.materiales_usd <= 0) return e.ejecutado_usd + e.comprometido_usd > 0 ? 'excedida' : 'sin_monto';
  const d = disponible(e);
  if (d < 0) return 'excedida';
  if ((usoPct(e) ?? 0) >= 90) return 'por_agotarse';
  return 'ok';
}

export async function refrescarPresupuesto(qc: QueryClient, proyectoId: string) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['presupuesto', proyectoId] }),
    qc.invalidateQueries({ queryKey: ['inicio', proyectoId] }),
  ]);
}

/** Cambia la partida de una requisición, compra urgente o entrada (null = sin partida). */
export async function asignarPartida(tipo: 'requisicion' | 'compra_urgente' | 'movimiento', id: string, partidaId: string | null) {
  const { error } = await supabase.rpc('asignar_partida', { p_tipo: tipo, p_id: id, p_partida: partidaId as string });
  if (error) throw error;
}
