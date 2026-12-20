// Catálogo común (materiales con sus unidades y proveedores) para los formularios de registro.
import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';
import { traerTodo } from './paginar';

export type UnidadMaterial = { unidad: string; factor: number };

export type MaterialCatalogo = {
  id: string;
  codigo: string;
  descripcion: string;
  categoria: string;
  unidad_base: string;
  /** La unidad base primero (factor 1), luego las de compra de mayor a menor. */
  unidades: UnidadMaterial[];
};

export function useMateriales() {
  return useQuery({
    queryKey: ['catalogo', 'materiales'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<MaterialCatalogo[]> => {
      const [mats, alternas] = await Promise.all([
        traerTodo((d, h) => supabase.from('materiales').select('id, codigo, descripcion, categoria, unidad_base').eq('activo', true).order('descripcion').order('id').range(d, h)),
        traerTodo((d, h) => supabase.from('material_unidades').select('material_id, unidad, factor').order('material_id').order('unidad').range(d, h)),
      ]);
      const por = new Map<string, UnidadMaterial[]>();
      for (const a of alternas) {
        const lista = por.get(a.material_id) ?? [];
        lista.push({ unidad: a.unidad, factor: Number(a.factor) });
        por.set(a.material_id, lista);
      }
      return mats.map((m) => ({
        ...m,
        unidades: [
          { unidad: m.unidad_base, factor: 1 },
          ...(por.get(m.id) ?? []).sort((a, b) => b.factor - a.factor),
        ],
      }));
    },
  });
}

export type Proveedor = { id: string; nombre: string; tipo: string };

export function useProveedores() {
  return useQuery({
    queryKey: ['catalogo', 'proveedores'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Proveedor[]> => {
      const { data, error } = await supabase.from('proveedores').select('id, nombre, tipo').eq('activo', true).order('nombre');
      if (error) throw error;
      return data;
    },
  });
}

/** Existencia actual por material en el proyecto (unidad base). */
export function useExistencias(proyectoId: string) {
  return useQuery({
    queryKey: ['inventario', proyectoId, 'saldos'],
    queryFn: async (): Promise<Map<string, number>> => {
      const { data, error } = await supabase.from('saldos').select('material_id, cantidad').eq('proyecto_id', proyectoId);
      if (error) throw error;
      return new Map(data.map((s) => [s.material_id, Number(s.cantidad)]));
    },
  });
}

/** Factor de una unidad para un material (1 si es la base). null si no está configurada. */
export function factorDe(material: MaterialCatalogo, unidad: string): number | null {
  return material.unidades.find((u) => u.unidad === unidad)?.factor ?? null;
}

/** Redondeo a 4 decimales, igual que la base de datos. */
export const redondear4 = (n: number) => Math.round(n * 10_000) / 10_000;
