import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import type { Permisos, ProyectoActual } from '../proyectos/proyecto';

export function soloTransporte(p: Permisos) {
  return !p.esAdmin && p.rol === 'transporte';
}

export function puedeVerPorRecoger(p: Permisos) {
  return p.esAdmin || p.rol === 'transporte' || p.rol === 'bodeguero' ||
    p.rol === 'residente' || p.rol === 'compras' || p.rol === 'gerente';
}

export function puedeRevisarEntrada(p: Permisos) {
  return p.esAdmin || p.rol === 'gerente' || p.rol === 'compras';
}

export const clavePorRecoger = (proyectoId: string) => ['por-recoger', proyectoId];

export function usePorRecoger(proyecto: ProyectoActual) {
  const activo = puedeVerPorRecoger(proyecto.permisos);
  const transporte = soloTransporte(proyecto.permisos);
  const clave = clavePorRecoger(proyecto.id);
  useCambiosEnVivo(activo ? proyecto.id : undefined,
    transporte ? ['recolecciones'] : ['recolecciones', 'requisiciones', 'movimientos'], [clave]);
  return useQuery({
    queryKey: clave,
    enabled: activo,
    // Transporte no recibe eventos de inventario ni de requisiciones.
    refetchInterval: transporte && proyecto.estado === 'activo' ? 15_000 : false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('por_recoger', { p_proyecto: proyecto.id });
      if (error) throw error;
      const grupos = new Map<string, typeof data>();
      for (const linea of data) {
        const grupo = grupos.get(linea.requisicion_id);
        if (grupo) grupo.push(linea);
        else grupos.set(linea.requisicion_id, [linea]);
      }
      return [...grupos.values()];
    },
  });
}

export function useDescripcionesProveedor(requisicionId: string, proveedorId: string, materiales: string[], habilitado: boolean) {
  return useQuery({
    queryKey: ['descripciones-proveedor-oc', requisicionId, proveedorId, materiales],
    enabled: habilitado && !!requisicionId && materiales.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('descripciones_proveedor_oc', {
        p_requisicion: requisicionId, p_materiales: materiales,
        ...(proveedorId ? { p_proveedor: proveedorId } : {}),
      });
      if (error) throw error;
      return new Map(data.map((l) => [l.material_id, l.descripcion_proveedor]));
    },
  });
}
