import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, type Tablas } from '../lib/supabase';

type Perfil = Tablas['perfiles']['Row'];

type EstadoSesion = {
  sesion: Session | null;
  perfil: Perfil | null;
  cargando: boolean;
  /** Llegó desde un enlace de invitación o de restablecer contraseña. */
  recuperando: boolean;
  /** La persona activó la verificación en dos pasos y esta sesión todavía no pasó el código. */
  faltaCodigo: boolean;
  salir: () => Promise<void>;
  /** true si la persona cerró sesión con «Salir» (no se recuerda la página para el siguiente usuario). */
  cerroSesion: boolean;
};

const SesionContext = createContext<EstadoSesion | null>(null);

export function SesionProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null);
  const [iniciando, setIniciando] = useState(true);
  const [recuperando, setRecuperando] = useState(false);
  const [cerroSesion, setCerroSesion] = useState(false);
  const queryClient = useQueryClient();
  // Nivel de verificación de la sesión actual (se calcula por token, para no usar el de una sesión anterior).
  const [nivel, setNivel] = useState<{ token: string; faltaCodigo: boolean } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSesion(data.session);
      setIniciando(false);
    });
    const { data } = supabase.auth.onAuthStateChange((evento, nueva) => {
      if (evento === 'PASSWORD_RECOVERY') setRecuperando(true);
      if (evento === 'SIGNED_OUT') queryClient.clear();
      if (evento === 'SIGNED_IN') setCerroSesion(false);
      setSesion(nueva);
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  const token = sesion?.access_token;
  useEffect(() => {
    if (!token) return;
    let vigente = true;
    void supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      if (!vigente) return;
      // Si no se puede leer el nivel, se deja pasar: la base igual exige el código para las acciones de admin.
      setNivel({ token, faltaCodigo: !!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2' });
    });
    return () => { vigente = false; };
  }, [token]);
  const nivelListo = !token || nivel?.token === token;

  const usuarioId = sesion?.user.id;
  // Se vuelve a leer seguido (y en cada cambio de pantalla, ver RequiereSesion):
  // si el admin desactiva a la persona, la base deja de devolver su perfil y la
  // app lo dice claro en vez de mostrar listas vacías.
  const perfil = useQuery({
    queryKey: ['perfil', usuarioId],
    enabled: !!usuarioId,
    staleTime: 0,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('perfiles').select('*').eq('id', usuarioId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const valor: EstadoSesion = {
    sesion,
    perfil: perfil.data ?? null,
    cargando: iniciando || !nivelListo || (!!usuarioId && perfil.isPending),
    faltaCodigo: nivelListo && !!token && !!nivel?.faltaCodigo,
    recuperando,
    cerroSesion,
    salir: async () => {
      setCerroSesion(true);
      await supabase.auth.signOut();
    },
  };

  return <SesionContext.Provider value={valor}>{children}</SesionContext.Provider>;
}

export function useSesion(): EstadoSesion {
  const ctx = useContext(SesionContext);
  if (!ctx) throw new Error('useSesion debe usarse dentro de SesionProvider');
  return ctx;
}
