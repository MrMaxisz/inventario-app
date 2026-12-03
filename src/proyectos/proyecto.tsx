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
  /** Encargados de bodega: bodegueros y residentes activos del proyecto. */
  bodega: string[];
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
          .select(`id, codigo, nombre, estado, ${SELECT_BODEGA}`)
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
        bodega: encargadosBodega(proy.data.bodega),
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

/** Columna para pedir, junto con un proyecto, a sus bodegueros y residentes. */
export const SELECT_BODEGA = 'bodega:proyecto_miembros!proyecto_miembros_proyecto_id_fkey(rol, perfil:perfiles!proyecto_miembros_usuario_id_fkey(nombre, activo))';

type MiembroBodega = { rol: string; perfil: { nombre: string; activo: boolean } | null };

/** Los encargados de bodega son quienes tienen rol de bodeguero o residente (y están activos). */
export function encargadosBodega(miembros: MiembroBodega[] | null | undefined): string[] {
  const orden = ['bodeguero', 'residente'];
  return (miembros ?? [])
    .filter((m) => orden.includes(m.rol) && m.perfil?.activo)
    .sort((a, b) => orden.indexOf(a.rol) - orden.indexOf(b.rol) || a.perfil!.nombre.localeCompare(b.perfil!.nombre, 'es'))
    .map((m) => m.perfil!.nombre);
}

/** «Bodeguero Demo y Residente Demo», o «sin asignar». */
export const textoBodega = (nombres: string[]) =>
  nombres.length ? new Intl.ListFormat('es', { type: 'conjunction' }).format(nombres) : 'sin asignar';

const ProyectoContext = createContext<ProyectoActual | null>(null);

export function ProyectoProvider({ proyecto, children }: { proyecto: ProyectoActual; children: ReactNode }) {
  return <ProyectoContext.Provider value={proyecto}>{children}</ProyectoContext.Provider>;
}

export function useProyecto(): ProyectoActual {
  const ctx = useContext(ProyectoContext);
  if (!ctx) throw new Error('useProyecto debe usarse dentro de un proyecto');
  return ctx;
}
