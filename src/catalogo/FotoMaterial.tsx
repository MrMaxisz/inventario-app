import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { comprimirFoto } from '../lib/fotos';

const BUCKET = 'materiales';

/** La foto que se muestra: la propia del equipo, si hay; si no, la del proveedor. */
export function fotoVisible(m: { foto: string | null; foto_propia: string | null }): string | null {
  return m.foto_propia ?? m.foto;
}

/** Enlace para mostrar la foto: la del proveedor tal cual, o la pública del bucket. */
export function urlFoto(foto: string | null | undefined): string | null {
  if (!foto) return null;
  if (foto.startsWith('https://')) return foto;
  return supabase.storage.from(BUCKET).getPublicUrl(foto).data.publicUrl;
}

/**
 * Foto de un material. Si no tiene o el sitio del proveedor ya no la sirve,
 * queda un cuadro gris con un ícono. No se manda la dirección de la app al proveedor.
 */
export function FotoMaterial({ foto, alt, tamano, className = '' }: { foto: string | null | undefined; alt: string; tamano: 'lista' | 'ficha'; className?: string }) {
  const url = urlFoto(foto);
  const [fallo, setFallo] = useState<string | null>(null);
  const caja = tamano === 'lista' ? 'h-12 w-12 rounded-md' : 'h-56 w-full rounded-lg sm:h-64 sm:w-64';
  if (!url || fallo === url) {
    return (
      <span className={`grid shrink-0 place-items-center border border-linea bg-suave text-tenue ${caja} ${className}`} aria-hidden={tamano === 'lista'}>
        <svg viewBox="0 0 24 24" className={tamano === 'lista' ? 'h-5 w-5' : 'h-10 w-10'} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m4 18 5-5 4 4 3-3 4 4" />
        </svg>
        {tamano === 'ficha' && <span className="sr-only">Sin foto</span>}
      </span>
    );
  }
  return (
    <img src={url} alt={tamano === 'lista' ? '' : alt} loading="lazy" decoding="async" referrerPolicy="no-referrer"
      onError={() => setFallo(url)}
      className={`shrink-0 border border-linea bg-white object-contain ${tamano === 'lista' ? 'p-0.5' : 'p-2'} ${caja} ${className}`} />
  );
}

/** Sube una foto tomada por el equipo y la deja como foto del material. */
export async function subirFotoPropia(materialId: string, archivo: File, anterior: string | null): Promise<void> {
  const comprimida = await comprimirFoto(archivo);
  const ruta = `propias/${materialId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(ruta, comprimida, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  const { error: err } = await supabase.from('materiales').update({ foto_propia: ruta }).eq('id', materialId).select('id').single();
  if (err) {
    await supabase.storage.from(BUCKET).remove([ruta]);
    throw err;
  }
  if (anterior) await supabase.storage.from(BUCKET).remove([anterior]);
}

/** Quita la foto propia: vuelve a verse la del proveedor, si hay. */
export async function quitarFotoPropia(materialId: string, ruta: string): Promise<void> {
  const { error } = await supabase.from('materiales').update({ foto_propia: null }).eq('id', materialId).select('id').single();
  if (error) throw error;
  await supabase.storage.from(BUCKET).remove([ruta]);
}
