import { useQuery } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { urlRestablecer } from '../escritorio/escritorio';

export type Usuario = {
  id: string; nombre: string; correo: string; telefono: string | null; es_admin: boolean; es_ceo: boolean; activo: boolean;
  creado_en: string; invitado_en: string | null; ultimo_ingreso: string | null; pendiente: boolean; proyectos: number;
};

export type EstadoUsuario = 'activo' | 'pendiente' | 'desactivado';
export const estadoUsuario = (u: Pick<Usuario, 'activo' | 'pendiente'>): EstadoUsuario => (!u.activo ? 'desactivado' : u.pendiente ? 'pendiente' : 'activo');

/** Todos los usuarios, con su estado en Auth (solo admin; la base lo exige). */
export function useUsuarios(habilitado = true) {
  return useQuery({
    queryKey: ['usuarios'],
    enabled: habilitado,
    queryFn: async (): Promise<Usuario[]> => {
      const { data, error } = await supabase.rpc('admin_listar_usuarios');
      if (error) throw error;
      return data;
    },
  });
}

type Pedido =
  | { accion: 'invitar'; correo: string; nombre: string; modo?: 'correo' | 'enlace' }
  | { accion: 'enviar_enlace' | 'generar_enlace' | 'desactivar' | 'reactivar'; usuario_id: string };

/** Llama a la Edge Function admin-usuarios y devuelve su respuesta o lanza un error en español. */
export async function adminUsuarios<T = Record<string, unknown>>(pedido: Pedido): Promise<T> {
  const { data, error } = await supabase.functions.invoke('admin-usuarios', {
    body: { ...pedido, volver_a: urlRestablecer() },
  });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const cuerpo = await error.context.json().catch(() => null);
      throw new Error(cuerpo?.error ?? 'No se pudo completar. Inténtalo de nuevo.');
    }
    if (!navigator.onLine) throw new Error(mensajeDeError(error));
    throw new Error('No se pudo conectar con el servidor. Revisa tu internet e inténtalo de nuevo.');
  }
  return data as T;
}
