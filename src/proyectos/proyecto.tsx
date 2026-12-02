import { createContext, useContext, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase, type RolProyecto } from '../lib/supabase';
import { useSesion } from '../auth/sesion';

export type Permisos = {
  esAdmin: boolean;
  rol: RolProyecto | null;
  verCostos: boolean;
  comprasUrgentes: boolean;
  ajustes: boolean;
  aprobarRequisiciones: boolean;
  exportar: boolean;
  /** Registra entradas, salidas y préstamos (bodeguero o residente, o admin). */
  bodega: boolean;
};

export type ProyectoActual = {
  id: string;
  codigo: string;
  nombre: string;
  estado: 'activo' | 'archivado';
  encargado: string | null;
  permisos: Permisos;
};

/**
 * Carga el proyecto y lo que el usuario puede hacer en él. Estos permisos solo
 * deciden qué botones se muestran: la base de datos vuelve a validar todo.
 */
export function useCargarProyecto(proyectoId: string | undefined) {
  const { perfil } = useSesion();
  return useQuery({
    queryKey: ['proyecto', proyectoId, perfil?.id],
    enabled: !!proyectoId && !!perfil,
    queryFn: async (): Promise<ProyectoActual | null> => {
      const [proy, miembro] = await Promise.all([
        supabase
          .from('proyectos')
          .select('id, codigo, nombre, estado, encargado:perfiles!proyectos_encargado_bodega_id_fkey(nombre)')
          .eq('id', proyectoId!)
          .maybeSingle(),
        supabase.from('proyecto_miembros').select('*').eq('proyecto_id', proyectoId!).eq('usuario_id', perfil!.id).maybeSingle(),
      ]);
      if (proy.error) throw proy.error;
      if (miembro.error) throw miembro.error;
      if (!proy.data) return null;
      const m = miembro.data;
      const esAdmin = !!perfil?.es_admin;
      return {
        id: proy.data.id,
        codigo: proy.data.codigo,
        nombre: proy.data.nombre,
        estado: proy.data.estado,
        encargado: proy.data.encargado?.nombre ?? null,
        permisos: {
          esAdmin,
          rol: m?.rol ?? null,
          verCostos: esAdmin || !!m?.ver_costos,
          comprasUrgentes: esAdmin || !!m?.compras_urgentes,
          ajustes: esAdmin || !!m?.ajustes,
          aprobarRequisiciones: !!m?.aprobar_requisiciones,
          exportar: esAdmin || !!m?.exportar,
          bodega: esAdmin || m?.rol === 'bodeguero' || m?.rol === 'residente',
        },
      };
    },
  });
}

const ProyectoContext = createContext<ProyectoActual | null>(null);

export function ProyectoProvider({ proyecto, children }: { proyecto: ProyectoActual; children: ReactNode }) {
  return <ProyectoContext.Provider value={proyecto}>{children}</ProyectoContext.Provider>;
}

export function useProyecto(): ProyectoActual {
  const ctx = useContext(ProyectoContext);
  if (!ctx) throw new Error('useProyecto debe usarse dentro de un proyecto');
  return ctx;
}
