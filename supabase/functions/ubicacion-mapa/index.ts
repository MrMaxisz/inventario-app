// Edge Function ubicacion-mapa: lee las coordenadas de un enlace corto de Google
// Maps (maps.app.goo.gl), que el navegador no puede seguir por sí solo.
// Solo la usa el administrador (soy_admin, con su token) y solo sigue enlaces de
// Google: no abre direcciones arbitrarias.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fallar = (error: string, status = 400) => responder({ error }, status);

const CORTO = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl)\//i;
const GOOGLE = /^https:\/\/((www|maps)\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl|consent\.google\.com)\//i;
const NO_SE_PUDO = 'No pude leer la ubicación de ese enlace. En Google Maps toca el lugar, mantén presionado el punto rojo y copia las coordenadas, o usa «Mi ubicación actual».';

// La misma lógica que src/proyectos/coordenadas.ts.
const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';
const PATRONES = [
  new RegExp(`!3d${NUM}!4d${NUM}`),
  new RegExp(`[?&](?:q|query|ll|destination|center|daddr)=${NUM}\\s*,\\s*\\+?${NUM}`),
  new RegExp(`@${NUM},${NUM}`),
];
function leer(texto: string) {
  let t = texto;
  try { t = decodeURIComponent(t); } catch { /* tal cual */ }
  for (const p of PATRONES) {
    const m = t.match(p);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { latitud: Math.round(lat * 1e6) / 1e6, longitud: Math.round(lng * 1e6) / 1e6 };
    }
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fallar('Método no permitido', 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !anon) return fallar('La función no está configurada en el servidor.', 500);
  const token = req.headers.get('Authorization') ?? '';
  if (!token.startsWith('Bearer ')) return fallar('Vuelve a ingresar.', 401);

  const comoUsuario = createClient(url, anon, {
    global: { headers: { Authorization: token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: esAdmin, error: errAdmin } = await comoUsuario.rpc('soy_admin');
  if (errAdmin) return fallar('Vuelve a ingresar.', 401);
  if (!esAdmin) return fallar('Solo el administrador cambia la ubicación del proyecto.', 403);

  let enlace = '';
  try {
    enlace = String((await req.json())?.enlace ?? '').trim();
  } catch {
    return fallar('Pedido inválido.');
  }
  if (!CORTO.test(enlace) || enlace.length > 300) return fallar('Pega un enlace de Google Maps (maps.app.goo.gl).');

  // Se siguen las redirecciones a mano (hasta 5), solo hacia dominios de Google.
  let actual = enlace;
  for (let i = 0; i < 5; i++) {
    const r = await fetch(actual, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) });
    const siguiente = r.headers.get('location');
    await r.body?.cancel();
    const encontrado = leer(actual) ?? (siguiente ? leer(siguiente) : null);
    if (encontrado) return responder(encontrado);
    if (!siguiente) break;
    const proxima = new URL(siguiente, actual).toString();
    // Google a veces pasa por la página de consentimiento con el destino en «continue».
    const destino = new URL(proxima).searchParams.get('continue');
    if (destino && leer(destino)) return responder(leer(destino));
    if (!GOOGLE.test(proxima)) break;
    actual = proxima;
  }
  return fallar(NO_SE_PUDO, 422);
});
