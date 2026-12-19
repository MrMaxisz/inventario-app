// Herramientas: datos y permisos (solo para mostrar botones; la base vuelve a validar).
import { useQuery, type QueryClient } from '@tanstack/react-query';
import { supabase, type Enums, type Tablas, type Vistas } from '../lib/supabase';
import { useSesion } from '../auth/sesion';
import type { ProyectoActual } from '../proyectos/proyecto';

export type EstadoHerramienta = Enums['estado_herramienta'];
export type CondicionHerramienta = Enums['condicion_herramienta'];
export type HerramientaVista = Vistas['v_herramientas']['Row'];
export type Herramienta = Tablas['herramientas']['Row'];
export type Solicitud = Vistas['v_solicitudes_herramienta']['Row'];
export type EstadoSolicitud = Enums['estado_solicitud_herramienta'];

export const ESTADOS_SOLICITUD: Record<EstadoSolicitud, { nombre: string; pill: 'ok' | 'alerta' | 'error' | 'neutro' }> = {
  pendiente: { nombre: 'Pendiente', pill: 'alerta' },
  despachada: { nombre: 'Entregada', pill: 'ok' },
  rechazada: { nombre: 'Rechazada', pill: 'error' },
  cancelada: { nombre: 'Cancelada', pill: 'neutro' },
};

export const ESTADOS: { valor: EstadoHerramienta; nombre: string; pill: 'ok' | 'alerta' | 'error' | 'neutro' }[] = [
  { valor: 'disponible', nombre: 'Disponible', pill: 'ok' },
  { valor: 'prestada', nombre: 'Prestada', pill: 'alerta' },
  { valor: 'mantenimiento', nombre: 'En mantenimiento', pill: 'neutro' },
  { valor: 'danada', nombre: 'Dañada', pill: 'error' },
  { valor: 'extraviada', nombre: 'Extraviada', pill: 'error' },
  { valor: 'baja', nombre: 'De baja', pill: 'neutro' },
];
export const nombreEstado = (e: string) => ESTADOS.find((x) => x.valor === e)?.nombre ?? e;
export const pillEstado = (e: string) => ESTADOS.find((x) => x.valor === e)?.pill ?? 'neutro';

export const CONDICIONES: { valor: CondicionHerramienta; nombre: string }[] = [
  { valor: 'buena', nombre: 'En buen estado' },
  { valor: 'danada', nombre: 'Dañada' },
  { valor: 'extraviada', nombre: 'No la devolvió (extraviada)' },
];
export const nombreCondicion = (c: string) => CONDICIONES.find((x) => x.valor === c)?.nombre ?? c;

const ROLES_FICHA = ['gerente', 'jefe_bodega', 'bodeguero', 'residente', 'residente_suplente', 'supervisor'];

/** Dar de alta en este proyecto: admin, o supervisor general, bodeguero o residente del proyecto activo. */
export const puedeDarDeAlta = (p: ProyectoActual) =>
  p.estado === 'activo' && (p.permisos.esAdmin || ROLES_FICHA.includes(p.permisos.rol ?? ''));

/** Editar la ficha: admin, o el personal de bodega o gerencia si la herramienta está en este proyecto. */
export const puedeEditarFicha = (h: { proyecto_id: string | null }, p: ProyectoActual) =>
  p.permisos.esAdmin || (h.proyecto_id === p.id && puedeDarDeAlta(p));

/** Pedir una herramienta: todos menos «solo lectura»; bodega no pide, la asigna directamente. */
export const puedeSolicitar = (h: { proyecto_id: string | null; estado: string }, p: ProyectoActual) =>
  p.estado === 'activo' && h.proyecto_id === p.id && h.estado === 'disponible' && !p.permisos.bodega
  && ['compras', 'gerente', 'tecnico'].includes(p.permisos.rol ?? '');

/** Despachar o rechazar solicitudes: bodeguero o residente (o admin) del proyecto activo. */
export const puedeDespachar = (p: ProyectoActual) => p.estado === 'activo' && p.permisos.bodega;

/** Asignar (prestar) y recibir: bodeguero o residente (o admin), con la herramienta en este proyecto activo. */
export const puedePrestar = (h: { proyecto_id: string | null }, p: ProyectoActual) =>
  p.estado === 'activo' && h.proyecto_id === p.id && p.permisos.bodega;

/** Cambiar estado o trasladar: admin, o supervisor general, bodeguero o residente si está aquí o en la bodega de la empresa. */
export const puedeCambiar = (h: { proyecto_id: string | null }, p: ProyectoActual) =>
  p.permisos.esAdmin || (puedeDarDeAlta(p) && (h.proyecto_id === p.id || h.proyecto_id === null));

export const claveHerramientas = (proyectoId: string) => ['herramientas', proyectoId];

/** Herramientas de este proyecto y, si la persona puede verlas, las de la bodega de la empresa. */
export function useHerramientas(proyectoId: string) {
  return useQuery({
    queryKey: claveHerramientas(proyectoId),
    queryFn: async (): Promise<HerramientaVista[]> => {
      const { data, error } = await supabase
        .from('v_herramientas')
        .select('*')
        .or(`proyecto_id.eq.${proyectoId},proyecto_id.is.null`)
        .order('codigo');
      if (error) throw error;
      return data;
    },
  });
}

export function useFicha(herramientaId: string | undefined) {
  return useQuery({
    queryKey: ['herramientas', 'ficha', herramientaId],
    enabled: !!herramientaId,
    queryFn: async () => {
      const [ficha, vista, prestamos, cambios, solicitudes] = await Promise.all([
        supabase.from('herramientas').select('*').eq('id', herramientaId!).maybeSingle(),
        supabase.from('v_herramientas').select('*').eq('id', herramientaId!).maybeSingle(),
        supabase.from('v_prestamos').select('*').eq('herramienta_id', herramientaId!).order('entregado_en', { ascending: false }),
        supabase.from('v_herramienta_cambios').select('*').eq('herramienta_id', herramientaId!).order('registrado_en', { ascending: false }),
        supabase.from('v_solicitudes_herramienta').select('*').eq('herramienta_id', herramientaId!).order('solicitado_en', { ascending: false }),
      ]);
      for (const r of [ficha, vista, prestamos, cambios, solicitudes]) if (r.error) throw r.error;
      if (!ficha.data || !vista.data) return null;
      return { ficha: ficha.data, vista: vista.data, prestamos: prestamos.data ?? [], cambios: cambios.data ?? [], solicitudes: solicitudes.data ?? [] };
    },
  });
}

export type Ficha = NonNullable<ReturnType<typeof useFicha>['data']>;

/** Personas del proyecto a las que se les puede prestar (con usuario activo). */
export function useEquipoProyecto(proyectoId: string) {
  return useQuery({
    queryKey: ['proyecto', proyectoId, 'equipo'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('proyecto_miembros')
        .select('usuario_id, rol, perfil:perfiles!proyecto_miembros_usuario_id_fkey(nombre, activo)')
        .eq('proyecto_id', proyectoId);
      if (error) throw error;
      return data
        .filter((m) => m.perfil?.activo && m.rol !== 'lectura')
        .map((m) => ({ id: m.usuario_id, nombre: m.perfil!.nombre, rol: m.rol }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    },
  });
}

/** Proyectos activos a los que la persona puede trasladar (el admin, a todos; los demás, donde son supervisor general, bodeguero o residente). */
export function useDestinos(esAdmin: boolean) {
  const { perfil } = useSesion();
  return useQuery({
    queryKey: ['herramientas', 'destinos', perfil?.id, esAdmin],
    enabled: !!perfil,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      if (esAdmin) {
        const { data, error } = await supabase.from('proyectos').select('id, codigo, nombre').eq('estado', 'activo').order('codigo');
        if (error) throw error;
        return data;
      }
      const { data, error } = await supabase
        .from('proyecto_miembros')
        .select('rol, proyecto:proyectos!proyecto_miembros_proyecto_id_fkey(id, codigo, nombre, estado)')
        .eq('usuario_id', perfil!.id)
        .in('rol', ROLES_FICHA as Enums['rol_proyecto'][]);
      if (error) throw error;
      return data
        .map((m) => m.proyecto)
        .filter((x): x is NonNullable<typeof x> => !!x && x.estado === 'activo')
        .map(({ id, codigo, nombre }) => ({ id, codigo, nombre }))
        .sort((a, b) => a.codigo.localeCompare(b.codigo, 'es'));
    },
  });
}

export const claveSolicitudes = (proyectoId: string) => ['herramientas', proyectoId, 'solicitudes'];

/** Solicitudes del proyecto (las más recientes primero). */
export function useSolicitudes(proyectoId: string) {
  return useQuery({
    queryKey: claveSolicitudes(proyectoId),
    queryFn: async (): Promise<Solicitud[]> => {
      const { data, error } = await supabase
        .from('v_solicitudes_herramienta')
        .select('*')
        .eq('proyecto_id', proyectoId)
        .order('solicitado_en', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });
}

/** Solicitudes pendientes del proyecto (para el contador del menú de bodega). */
export function usePendientes(proyectoId: string | undefined) {
  return useQuery({
    queryKey: ['herramientas', proyectoId, 'pendientes'],
    enabled: !!proyectoId,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('solicitudes_herramienta')
        .select('id', { count: 'exact', head: true })
        .eq('proyecto_id', proyectoId!)
        .eq('estado', 'pendiente');
      if (error) throw error;
      return count ?? 0;
    },
  });
}

/** Préstamos vencidos del proyecto (para el contador del menú). */
export function useVencidas(proyectoId: string | undefined) {
  return useQuery({
    queryKey: ['herramientas', proyectoId, 'vencidas'],
    enabled: !!proyectoId,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('v_herramientas')
        .select('id', { count: 'exact', head: true })
        .eq('proyecto_id', proyectoId!)
        .eq('vencida', true);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export async function refrescarHerramientas(qc: QueryClient) {
  await qc.invalidateQueries({ queryKey: ['herramientas'] });
}
