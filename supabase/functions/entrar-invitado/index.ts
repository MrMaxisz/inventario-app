// Edge Function entrar-invitado: crea un usuario temporal de solo lectura para recorrer la demo.
//
// Solo funciona si el servidor tiene el secreto INVITADO_HABILITADO=true (en la
// demo). En producción no se define y la función responde que no está habilitada.
//
// El usuario se marca con app_metadata.invitado = true (solo la clave service_role
// puede escribir app_metadata). La base le da rol «Solo lectura» con costos en
// todos los proyectos y lo oculta de las listas (ver la migración
// 20261210000100_endurecimiento_invitado.sql). Los invitados de más de 24 horas se
// borran en cada llamada. Se usa esto y no el ingreso anónimo de Supabase porque
// ese exige abrir el registro público.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fallar = (error: string, status = 400) => responder({ error }, status);

/** Tope de invitados nuevos por hora, para que nadie llene la base de usuarios. */
const MAX_POR_HORA = 30;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fallar('Método no permitido', 405);
  if (Deno.env.get('INVITADO_HABILITADO') !== 'true') return fallar('El acceso de invitado no está habilitado.', 403);

  const url = Deno.env.get('SUPABASE_URL');
  const servicio = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !servicio) return fallar('La función no está configurada en el servidor.', 500);
  const admin = createClient(url, servicio, { auth: { persistSession: false, autoRefreshToken: false } });

  // Limpieza: invitados de más de 24 horas (la base borra su perfil; aquí, su usuario de Auth).
  const { data: viejos } = await admin.rpc('limpiar_invitados');
  for (const id of (viejos as string[] | null) ?? []) {
    await admin.auth.admin.deleteUser(id).catch(() => undefined);
  }

  const haceUnaHora = new Date(Date.now() - 3_600_000).toISOString();
  const { count, error: errCuenta } = await admin
    .from('perfiles').select('id', { count: 'exact', head: true })
    .eq('es_invitado', true).gte('creado_en', haceUnaHora);
  if (errCuenta) return fallar('No se pudo crear el acceso de invitado. Inténtalo de nuevo.', 500);
  if ((count ?? 0) >= MAX_POR_HORA) return fallar('Hay muchos invitados en este momento. Inténtalo dentro de un rato.', 429);

  const correo = `invitado-${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}@invitado.invalid`;
  // Aleatoria y larga; con mayúscula, número y símbolo por si el proyecto exige contraseñas complejas.
  const clave = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '') + 'Aa1!';
  const { error } = await admin.auth.admin.createUser({
    email: correo,
    password: clave,
    email_confirm: true,
    app_metadata: { invitado: true },
    user_metadata: { nombre: 'Invitado' },
  });
  if (error) return fallar('No se pudo crear el acceso de invitado. Inténtalo de nuevo.', 500);
  return responder({ correo, clave });
});
