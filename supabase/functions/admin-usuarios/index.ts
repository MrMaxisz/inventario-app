// Edge Function admin-usuarios: lo que la app no puede hacer con la clave pública.
//   invitar        crea la cuenta y envía el correo de invitación; con modo «enlace»
//                  no envía correo y devuelve el enlace para mandarlo por otro medio
//   enviar_enlace  reenvía la invitación o envía el enlace para cambiar la contraseña
//   generar_enlace lo mismo, sin correo: devuelve el enlace (vence y sirve una sola vez)
//   desactivar    corta el acceso al instante (perfil inactivo + bloqueo en Auth)
//   reactivar     lo devuelve
//
// Seguridad: primero se pregunta a la base, con el token de quien llama, si es
// administrador (soy_admin respeta la regla de 2FA). Solo después se usa la clave
// service_role, que existe únicamente como variable de entorno del servidor.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fallar = (error: string, status = 400) => responder({ error }, status);

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// «Desactivado» en Auth: bloqueo por 100 años (se levanta al reactivar).
const BLOQUEO = '876000h';

type Pedido = {
  accion?: string;
  correo?: string;
  nombre?: string;
  usuario_id?: string;
  /** «enlace»: crear la cuenta sin enviar correo y devolver el enlace. */
  modo?: string;
  /** Página de la app donde la persona crea su contraseña (debe estar permitida en Auth). */
  volver_a?: string;
};

function traducir(mensaje: string): string {
  if (/already been registered|already registered|already exists/i.test(mensaje)) return 'Ya existe un usuario con ese correo.';
  if (/rate limit/i.test(mensaje)) return 'Se enviaron demasiados correos. Espera un rato e inténtalo de nuevo.';
  if (/invalid.*email|email.*invalid/i.test(mensaje)) return 'El correo no es válido.';
  return mensaje;
}

// Enlace para compartir por WhatsApp o Teams. No se comparte el enlace de Supabase
// (/auth/v1/verify): la vista previa de WhatsApp lo abre al pegarlo y gasta el
// código de un solo uso. Este lleva a la app, que usa el código solo cuando la
// persona toca «Continuar».
function enlaceParaCompartir(volverA: string | undefined, props: { action_link: string; hashed_token: string }, tipo: 'invite' | 'recovery') {
  if (!volverA) return props.action_link;
  const url = new URL(volverA);
  url.searchParams.set('token_hash', props.hashed_token);
  url.searchParams.set('tipo', tipo);
  return url.toString();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fallar('Método no permitido', 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const servicio = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !servicio) return fallar('La función no está configurada en el servidor.', 500);

  const token = req.headers.get('Authorization') ?? '';
  if (!token.startsWith('Bearer ')) return fallar('Vuelve a ingresar.', 401);

  // Cliente con la identidad de quien llama: RLS y las funciones de la base aplican.
  const comoUsuario = createClient(url, anon, {
    global: { headers: { Authorization: token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: esAdmin, error: errAdmin } = await comoUsuario.rpc('soy_admin');
  if (errAdmin) return fallar('Tu sesión venció. Vuelve a ingresar.', 401);
  if (esAdmin !== true) return fallar('Solo el administrador administra usuarios.', 403);

  const admin = createClient(url, servicio, { auth: { persistSession: false, autoRefreshToken: false } });

  let pedido: Pedido;
  try {
    pedido = await req.json();
  } catch {
    return fallar('Pedido no válido.');
  }
  const volverA = pedido.volver_a && /^https?:\/\//.test(pedido.volver_a) ? pedido.volver_a : undefined;

  switch (pedido.accion) {
    case 'invitar': {
      const correo = (pedido.correo ?? '').trim().toLowerCase();
      const nombre = (pedido.nombre ?? '').trim();
      if (!nombre) return fallar('Escribe el nombre.');
      if (!CORREO.test(correo)) return fallar('El correo no es válido.');
      // Auth reenviaría la invitación a una cuenta pendiente sin avisar: mejor decirlo.
      const { data: existe } = await admin.from('perfiles').select('id').eq('correo', correo).maybeSingle();
      if (existe) return fallar('Ya existe un usuario con ese correo. Búscalo en la lista.');
      // El perfil lo crea un trigger de la base con el nombre que va en «data».
      if (pedido.modo === 'enlace') {
        const { data, error } = await admin.auth.admin.generateLink({ type: 'invite', email: correo, options: { data: { nombre }, redirectTo: volverA } });
        if (error) return fallar(traducir(error.message));
        return responder({ id: data.user.id, enlace: enlaceParaCompartir(volverA, data.properties, 'invite') });
      }
      const { data, error } = await admin.auth.admin.inviteUserByEmail(correo, { data: { nombre }, redirectTo: volverA });
      if (error) return fallar(traducir(error.message));
      return responder({ id: data.user.id });
    }

    case 'generar_enlace': {
      const { data, error } = await admin.auth.admin.getUserById(pedido.usuario_id ?? '');
      if (error || !data.user?.email) return fallar('El usuario no existe.');
      const u = data.user;
      if (u.banned_until && new Date(u.banned_until) > new Date()) return fallar('El usuario está desactivado. Reactívalo primero.');
      // Si nunca entró, enlace de invitación; si ya tiene cuenta, enlace para crear una contraseña nueva.
      const pendiente = !u.last_sign_in_at && !u.email_confirmed_at;
      const { data: enlace, error: errEnlace } = await admin.auth.admin.generateLink(
        pendiente
          ? { type: 'invite', email: u.email, options: { redirectTo: volverA } }
          : { type: 'recovery', email: u.email, options: { redirectTo: volverA } });
      if (errEnlace) return fallar(traducir(errEnlace.message));
      return responder({ tipo: pendiente ? 'invitacion' : 'restablecer', enlace: enlaceParaCompartir(volverA, enlace.properties, pendiente ? 'invite' : 'recovery') });
    }

    case 'enviar_enlace': {
      const { data, error } = await admin.auth.admin.getUserById(pedido.usuario_id ?? '');
      if (error || !data.user?.email) return fallar('El usuario no existe.');
      const u = data.user;
      if (u.banned_until && new Date(u.banned_until) > new Date()) return fallar('El usuario está desactivado. Reactívalo primero.');
      // Si nunca entró, se le reenvía la invitación; si ya tiene cuenta, el enlace para cambiar la contraseña.
      const pendiente = !u.last_sign_in_at && !u.email_confirmed_at;
      const { error: errEnvio } = pendiente
        ? await admin.auth.admin.inviteUserByEmail(u.email, { redirectTo: volverA })
        : await admin.auth.resetPasswordForEmail(u.email, { redirectTo: volverA });
      if (errEnvio) return fallar(traducir(errEnvio.message));
      return responder({ enviado: pendiente ? 'invitacion' : 'restablecer', correo: u.email });
    }

    case 'desactivar':
    case 'reactivar': {
      const activo = pedido.accion === 'reactivar';
      const id = pedido.usuario_id ?? '';
      // Primero el perfil, con la identidad del admin: la base valida (no a sí mismo)
      // y deja la bitácora. Desde aquí RLS ya le niega los datos, aunque tenga la app abierta.
      const { error } = await comoUsuario.rpc('admin_actualizar_usuario', { p_usuario: id, p_activo: activo });
      if (error) return fallar(error.message);
      // Luego Auth: sin poder renovar la sesión ni volver a ingresar.
      const { error: errAuth } = await admin.auth.admin.updateUserById(id, { ban_duration: activo ? 'none' : BLOQUEO });
      if (errAuth) return responder({ ok: true, aviso: 'El perfil quedó actualizado, pero no se pudo cambiar el bloqueo de ingreso. Inténtalo de nuevo.' });
      return responder({ ok: true });
    }

    default:
      return fallar('Acción no válida.');
  }
});
