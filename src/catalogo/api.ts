// Datos y permisos del catálogo común (materiales, unidades y proveedores).
import { rolEfectivo } from '../proyectos/proyecto';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { supabase, type Enums, type RolProyecto, type Tablas } from '../lib/supabase';
import { useSesion } from '../auth/sesion';
import { puedeVerPreciosPagados } from '../usuarios/permisos';
import { traerTodo } from '../lib/paginar';

export type Material = Tablas['materiales']['Row'] & { alternas: { unidad: string; factor: number }[] };
export type Proveedor = Tablas['proveedores']['Row'];
export type Unidad = Tablas['unidades']['Row'];
export type TipoProveedor = Enums['tipo_proveedor'];
export type TipoUnidad = Enums['tipo_unidad'];

export const TIPOS_PROVEEDOR: { valor: TipoProveedor; nombre: string }[] = [
  { valor: 'empresa', nombre: 'Empresa / distribuidor' },
  { valor: 'ferreteria', nombre: 'Ferretería' },
  { valor: 'persona', nombre: 'Persona' },
];

export const TIPOS_UNIDAD: { valor: TipoUnidad; nombre: string }[] = [
  { valor: 'conteo', nombre: 'Conteo (unidad, caja)' },
  { valor: 'longitud', nombre: 'Longitud (metro, rollo)' },
  { valor: 'peso', nombre: 'Peso (kilogramo)' },
  { valor: 'volumen', nombre: 'Volumen (galón, litro)' },
];

export const nombreTipoProveedor = (t: string) => TIPOS_PROVEEDOR.find((x) => x.valor === t)?.nombre ?? t;

/**
 * Lo que la persona puede hacer en el catálogo. Igual que en la base:
 * crean admin, compras, supervisor general, bodeguero y residente; editan admin y compras;
 * los precios de lista los ven admin, compras y quien tiene «ver costos».
 * Solo deciden qué botones se muestran: la base vuelve a validar todo.
 */
export function usePermisosCatalogo() {
  const { perfil } = useSesion();
  const esAdmin = !!perfil?.es_admin;
  const miembros = useQuery({
    queryKey: ['catalogo', 'mis-permisos', perfil?.id],
    enabled: !!perfil,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('proyecto_miembros')
        .select('rol, ver_costos, proyecto:proyectos!proyecto_miembros_proyecto_id_fkey(estado)')
        .eq('usuario_id', perfil!.id);
      if (error) throw error;
      return data;
    },
  });
  const activos = (miembros.data ?? []).filter((m) => m.proyecto?.estado === 'activo');
  const tiene = (roles: RolProyecto[]) => activos.some((m) => roles.includes(rolEfectivo(m.rol)!));
  return {
    cargando: miembros.isPending && !esAdmin,
    crear: esAdmin || tiene(['compras', 'gerente', 'bodeguero', 'residente']),
    editar: esAdmin || tiene(['compras']),
    verPrecios: esAdmin || (miembros.data ?? []).some((m) => m.ver_costos || m.rol === 'compras'),
    verPreciosPagados: puedeVerPreciosPagados(esAdmin, miembros.data ?? []),
    unidades: esAdmin,
  };
}

/** Todos los materiales (activos e inactivos) con sus unidades alternas. */
export function useMaterialesCatalogo() {
  return useQuery({
    queryKey: ['catalogo', 'materiales-todos'],
    queryFn: async (): Promise<Material[]> => {
      const [mats, alternas] = await Promise.all([
        traerTodo((d, h) => supabase.from('materiales').select('*').order('descripcion').order('id').range(d, h)),
        traerTodo((d, h) => supabase.from('material_unidades').select('material_id, unidad, factor').order('material_id').order('unidad').range(d, h)),
      ]);
      const por = new Map<string, { unidad: string; factor: number }[]>();
      for (const a of alternas) {
        const lista = por.get(a.material_id) ?? [];
        lista.push({ unidad: a.unidad, factor: Number(a.factor) });
        por.set(a.material_id, lista);
      }
      return mats.map((m) => ({ ...m, alternas: (por.get(m.id) ?? []).sort((a, b) => b.factor - a.factor) }));
    },
  });
}

/** SKU y precios de lista de un material. Vacío si la persona no los puede ver (lo filtra la base). */
export function usePreciosMaterial(materialId: string | undefined, habilitado: boolean) {
  return useQuery({
    queryKey: ['catalogo', 'precios', materialId],
    enabled: !!materialId && habilitado,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('material_proveedores')
        .select('id, sku, precio_lista, unidad, fecha_precio, notas, descripcion_proveedor, proveedor:proveedores!material_proveedores_proveedor_id_fkey(id, nombre)')
        .eq('material_id', materialId!)
        .order('fecha_precio', { ascending: false, nullsFirst: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useProveedoresCatalogo() {
  return useQuery({
    queryKey: ['catalogo', 'proveedores-todos'],
    queryFn: async (): Promise<Proveedor[]> => {
      const { data, error } = await supabase.from('proveedores').select('*').order('nombre');
      if (error) throw error;
      return data;
    },
  });
}

export function useUnidades() {
  return useQuery({
    queryKey: ['catalogo', 'unidades'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Unidad[]> => {
      const { data, error } = await supabase.from('unidades').select('*').order('nombre');
      if (error) throw error;
      return data;
    },
  });
}

/** Tras un cambio: se refrescan el catálogo y las pantallas que muestran nombres de materiales. */
export async function refrescarCatalogo(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['catalogo'] }),
    qc.invalidateQueries({ queryKey: ['inventario'] }),
  ]);
}

/** Convierte "1,5" o "1.5" en número; null si no es un número válido. */
export function leerNumero(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  if (!limpio) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}
