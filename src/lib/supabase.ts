import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const clave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

if (!url || !clave) {
  throw new Error('Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY. Copia .env.example como .env.local y complétalo.');
}

// Solo la clave pública: todo lo protege RLS en la base de datos.
export const supabase = createClient<Database>(url, clave, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type Tablas = Database['public']['Tables'];
export type Vistas = Database['public']['Views'];
export type Enums = Database['public']['Enums'];
export type RolProyecto = Enums['rol_proyecto'];
