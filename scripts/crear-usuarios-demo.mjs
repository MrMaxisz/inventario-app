// Crea los 7 usuarios FICTICIOS de la demo en un proyecto de Supabase en la nube.
// Usa la clave service_role, que NUNCA va en la app ni en el repositorio:
// se pasa solo como variable de entorno al correr este script en tu computadora.
//
//   SUPABASE_URL=https://xxxx.supabase.co \
//   SUPABASE_SERVICE_ROLE_KEY=... \
//   DEMO_PASSWORD='una-clave-larga-para-la-demo' \
//   node scripts/crear-usuarios-demo.mjs
//
// Después se cargan los datos con supabase/seed/02_datos_demo.sql (ver docs/08-despliegue.md).
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const servicio = process.env.SUPABASE_SERVICE_ROLE_KEY;
const clave = process.env.DEMO_PASSWORD;

if (!url || !servicio || !clave) {
  console.error('Faltan SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY o DEMO_PASSWORD.');
  process.exit(1);
}
if (clave.length < 12) {
  console.error('Usa una DEMO_PASSWORD de al menos 12 caracteres.');
  process.exit(1);
}

const USUARIOS = [
  ['admin@demo.test', 'Administración Demo'],
  ['compras@demo.test', 'Compras Demo'],
  ['gerente@demo.test', 'Gerente Demo'],
  ['bodega@demo.test', 'Bodeguero Demo'],
  ['residente@demo.test', 'Residente Demo'],
  ['tecnico@demo.test', 'Técnico Demo'],
  ['lectura@demo.test', 'Consulta Demo'],
];

const supabase = createClient(url, servicio, { auth: { persistSession: false, autoRefreshToken: false } });

for (const [email, nombre] of USUARIOS) {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: clave,
    email_confirm: true,
    user_metadata: { nombre },
  });
  if (error) {
    console.log(`- ${email}: ${error.message}`);
    continue;
  }
  console.log(`✓ ${email} (${data.user.id})`);
}

// El administrador de la demo.
const { error } = await supabase.from('perfiles').update({ es_admin: true }).eq('correo', 'admin@demo.test');
console.log(error ? `No se pudo marcar al administrador: ${error.message}` : '✓ admin@demo.test es administrador');
