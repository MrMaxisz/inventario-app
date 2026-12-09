import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';

/** De una lista de movimientos, los que ya fueron revertidos. */
export async function revertidos(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await supabase.from('movimientos').select('movimiento_revertido_id').in('movimiento_revertido_id', ids);
  if (error) throw error;
  return new Set(data.map((r) => r.movimiento_revertido_id!));
}

/**
 * Entradas con diferencias que aún están pendientes de revisión.
 * Una entrada revertida ya no necesita revisión.
 */
export function usePorRevisar(proyectoId: string, activo: boolean) {
  const clave = ['movimientos', proyectoId, 'por-revisar'];
  useCambiosEnVivo(activo ? proyectoId : undefined, ['movimientos', 'revisiones_entrada'], [clave]);
  return useQuery({
    queryKey: clave,
    enabled: activo,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('movimientos')
        .select('id, revision:revisiones_entrada(movimiento_id)')
        .eq('proyecto_id', proyectoId)
        .eq('requiere_revision', true)
        .is('revision', null);
      if (error) throw error;
      const anulados = await revertidos(data.map((m) => m.id));
      return data.filter((m) => !anulados.has(m.id)).length;
    },
  });
}
