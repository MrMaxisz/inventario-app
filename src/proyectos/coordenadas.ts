// Lee coordenadas de un enlace de Google Maps o de un texto «13.6929, -89.2182».
// La misma lógica está en supabase/functions/ubicacion-mapa (para enlaces cortos).

export type Coordenadas = { latitud: number; longitud: number };

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';
const PATRONES = [
  new RegExp(`!3d${NUM}!4d${NUM}`), // el punto exacto del lugar
  new RegExp(`[?&](?:q|query|ll|destination|center|daddr)=${NUM}\\s*,\\s*\\+?${NUM}`),
  new RegExp(`@${NUM},${NUM}`), // centro del mapa
  new RegExp(`^\\s*${NUM}\\s*,\\s*${NUM}\\s*$`), // coordenadas escritas
];

export function validas(lat: number, lng: number): Coordenadas | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { latitud: Math.round(lat * 1e6) / 1e6, longitud: Math.round(lng * 1e6) / 1e6 };
}

export function leerCoordenadas(texto: string): Coordenadas | null {
  let t = texto.trim();
  try { t = decodeURIComponent(t); } catch { /* se usa tal cual */ }
  for (const p of PATRONES) {
    const m = t.match(p);
    if (m) {
      const c = validas(Number(m[1]), Number(m[2]));
      if (c) return c;
    }
  }
  return null;
}

/** Enlaces cortos que comparte la app de Google Maps; se resuelven en el servidor. */
export const esEnlaceCorto = (texto: string) => /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(texto.trim());

/** Enlaces oficiales de Google Maps (no necesitan clave). */
export const enlaceMapa = (c: Coordenadas) =>
  `https://www.google.com/maps/search/?api=1&query=${c.latitud},${c.longitud}`;
export const enlaceComoLlegar = (c: Coordenadas) =>
  `https://www.google.com/maps/dir/?api=1&destination=${c.latitud},${c.longitud}`;
