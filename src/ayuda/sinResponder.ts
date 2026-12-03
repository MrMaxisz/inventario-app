import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

/** Cuántos mensajes del personal esperan respuesta (solo para el administrador). */
export function useSugerenciasSinResponder(esAdmin: boolean) {
  return useQuery({
    queryKey: ['sugerencias', 'sin-responder'],
    enabled: esAdmin,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const { count, error } = await supabase.from('sugerencias').select('id', { count: 'exact', head: true }).is('respuesta', null);
      if (error) throw error;
      return count ?? 0;
    },
  });
}
