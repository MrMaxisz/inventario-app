import { supabase } from './supabase';

export type Contacto = { correo: string; telefono: string | null };

/**
 * Correo y teléfono de varias personas. La tabla perfiles ya no los entrega
 * directo: la base decide qué puede ver cada quien (un invitado, solo los suyos).
 * Quien no aparece en el resultado se muestra sin datos de contacto.
 */
export async function contactosDe(ids: string[]): Promise<Map<string, Contacto>> {
  const unicos = [...new Set(ids)];
  if (unicos.length === 0) return new Map();
  const { data, error } = await supabase.rpc('contactos', { p_ids: unicos });
  if (error) throw error;
  return new Map((data ?? []).map((c) => [c.id, { correo: c.correo, telefono: c.telefono }]));
}
