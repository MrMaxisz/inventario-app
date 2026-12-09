import { useQuery } from '@tanstack/react-query';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { supabase, type Tablas } from '../lib/supabase';
import type { ProyectoActual } from '../proyectos/proyecto';
import { traerTodo } from '../reportes/comun';

export const TIPOS_FRENTE = [
  { valor: 'nivel', nombre: 'Nivel' },
  { valor: 'frente', nombre: 'Frente' },
  { valor: 'area', nombre: 'Área' },
  { valor: 'otro', nombre: 'Otro' },
] as const;

export type Frente = Pick<Tablas['frentes']['Row'], 'id' | 'nombre' | 'tipo' | 'orden' | 'activo'>;

export const puedeEditarFrentes = (p: ProyectoActual) =>
  p.estado === 'activo' && (p.permisos.esAdmin || p.permisos.rol === 'gerente' || p.permisos.rol === 'residente');

export function useFrentes(proyectoId: string, habilitado = true) {
  return useQuery({
    queryKey: ['frentes', proyectoId, 'lista'],
    enabled: habilitado,
    queryFn: (): Promise<Frente[]> => traerTodo((desde, hasta) =>
      supabase.from('frentes').select('id, nombre, tipo, orden, activo')
        .eq('proyecto_id', proyectoId).order('orden').order('nombre').order('id').range(desde, hasta),
    ),
  });
}

export function useEstadoFrentes(proyectoId: string) {
  return useQuery({
    queryKey: ['frentes', proyectoId, 'estado'],
    queryFn: () => traerTodo((desde, hasta) =>
      supabase.rpc('estado_frentes', { p_proyecto: proyectoId })
        .order('orden').order('frente').order('frente_id').order('codigo').order('material_id').range(desde, hasta),
    ),
  });
}

export type EstadoFrente = NonNullable<ReturnType<typeof useEstadoFrentes>['data']>[number];

export function useFrentesCompletos(proyectoId: string) {
  const clave = ['frentes', proyectoId, 'completos'];
  useCambiosEnVivo(proyectoId, ['requisiciones', 'movimientos'], [clave]);
  return useQuery({
    queryKey: clave,
    queryFn: () => traerTodo((desde, hasta) => supabase.rpc('frentes_completos', { p_proyecto: proyectoId })
      .order('completo_desde', { ascending: false, nullsFirst: false }).order('frente_id').range(desde, hasta)),
  });
}
