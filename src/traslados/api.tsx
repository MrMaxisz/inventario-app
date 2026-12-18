import { useEffect, useId } from 'react';
import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { supabase, type Enums } from '../lib/supabase';
import type { ProyectoActual } from '../proyectos/proyecto';
import { Pill } from '../ui/Estados';

export type EstadoTraslado = Enums['estado_traslado'];

export const numeroTraslado = (n: number) => `TR-${String(n).padStart(4, '0')}`;

export function PillEstadoTraslado({ estado }: { estado: EstadoTraslado }) {
  if (estado === 'en_camino') return <Pill tipo="alerta">En camino</Pill>;
  if (estado === 'cancelado') return <Pill tipo="error">Cancelado</Pill>;
  return <Pill tipo="ok">Recibido</Pill>;
}

/** Bodeguero, residente o admin de una obra activa: envía, recibe y cancela. */
export const puedeMoverTraslados = (p: ProyectoActual) => p.estado === 'activo' && p.permisos.bodega;

/**
 * Avisos al instante de traslados que salen de la obra o que llegan a ella.
 * Realtime filtra por una sola columna, así que se escuchan las dos.
 */
export function useTrasladosEnVivo(proyectoId: string | undefined, claves: QueryKey[]) {
  const queryClient = useQueryClient();
  const unico = useId();
  const firma = JSON.stringify(claves);
  useEffect(() => {
    if (!proyectoId) return;
    const refrescar = () => {
      for (const clave of JSON.parse(firma) as QueryKey[]) void queryClient.invalidateQueries({ queryKey: clave });
    };
    const canal = supabase.channel(`traslados-${proyectoId}-${unico}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'traslados', filter: `proyecto_id=eq.${proyectoId}` }, refrescar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'traslados', filter: `proyecto_destino=eq.${proyectoId}` }, refrescar)
      .subscribe();
    return () => { void supabase.removeChannel(canal); };
  }, [proyectoId, firma, queryClient, unico]);
}

/** Traslados en camino hacia esta obra, para el contador del menú (solo bodega). */
export function usePorRecibir(proyecto: ProyectoActual | undefined) {
  const activo = !!proyecto && puedeMoverTraslados(proyecto);
  const clave = ['traslados', proyecto?.id, 'por-recibir'];
  useTrasladosEnVivo(activo ? proyecto.id : undefined, [clave]);
  return useQuery({
    queryKey: clave,
    enabled: activo,
    queryFn: async () => {
      const { count, error } = await supabase.from('traslados').select('id', { count: 'exact', head: true })
        .eq('proyecto_destino', proyecto!.id).eq('estado', 'en_camino');
      if (error) throw error;
      return count ?? 0;
    },
  });
}
