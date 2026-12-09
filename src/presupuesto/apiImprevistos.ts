import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { traerTodo } from '../reportes/comun';

export const ESTADOS_IMPREVISTO = {
  abierto: 'Abierto', resuelto: 'Resuelto', descartado: 'Descartado',
} as const;
export type EstadoImprevisto = keyof typeof ESTADOS_IMPREVISTO;

export function useImprevistos(proyecto: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['presupuesto', proyecto, 'imprevistos'],
    enabled: habilitado,
    queryFn: () => traerTodo((desde, hasta) => supabase.from('imprevistos')
      .select('id, descripcion, monto_estimado_usd, estado, fecha, registrado_en, frente_id, partida_id, nota_cierre, frente:frentes(nombre), partida:partidas(codigo,nombre), autor:perfiles!imprevistos_registrado_por_fkey(nombre)')
      .eq('proyecto_id', proyecto).order('fecha', { ascending: false }).order('registrado_en', { ascending: false }).order('id').range(desde, hasta)),
  });
}

export type Imprevisto = NonNullable<ReturnType<typeof useImprevistos>['data']>[number];

export function useProyeccionCierre(proyecto: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['presupuesto', proyecto, 'proyeccion'],
    enabled: habilitado,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('proyeccion_cierre', { p_proyecto: proyecto }).single();
      if (error) throw error;
      return data;
    },
  });
}
