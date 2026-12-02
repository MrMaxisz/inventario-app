// Sube una imagen de relleno «COMPROBANTE FICTICIO» a cada ruta de foto que usan los
// datos de demostración (entradas y compras urgentes), para que la demo muestre fotos.
// Usa la clave service_role: solo en tu computadora, como variable de entorno.
//
//   SUPABASE_URL=http://127.0.0.1:54321 \
//   SUPABASE_SERVICE_ROLE_KEY=... \
//   node scripts/subir-fotos-demo.mjs
//
// En local, `npm run db:fotos-demo` toma ambos valores de `supabase status`.
// No reemplaza fotos que ya existen (las que suben las personas desde la app).
import { readFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

let url = process.env.SUPABASE_URL;
let servicio = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !servicio) {
  // Sin variables: se asume Supabase local y se leen de `supabase status` (sin imprimirlas).
  try {
    const salida = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const valor = (nombre) => salida.match(new RegExp(`^${nombre}="?([^"\n]+)"?$`, 'm'))?.[1];
    url = valor('API_URL');
    servicio = valor('SERVICE_ROLE_KEY');
  } catch {
    // se informa abajo
  }
}
if (!url || !servicio) {
  console.error('Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (o Supabase local no está corriendo).');
  process.exit(1);
}

const supabase = createClient(url, servicio, { auth: { persistSession: false } });
const imagen = await readFile(new URL('../supabase/seed/comprobante-demo.jpg', import.meta.url));

const rutas = new Set();
for (const tabla of ['movimientos', 'compras_urgentes']) {
  const { data, error } = await supabase.from(tabla).select('comprobante_ruta').like('comprobante_ruta', '%/demo/%');
  if (error) {
    console.error(`No se pudo leer ${tabla}: ${error.message}`);
    process.exit(1);
  }
  for (const fila of data) rutas.add(fila.comprobante_ruta);
}

let subidas = 0;
let existentes = 0;
for (const ruta of rutas) {
  const { error } = await supabase.storage.from('comprobantes').upload(ruta, imagen, { contentType: 'image/jpeg', upsert: false });
  if (!error) subidas++;
  else if (/exists|Duplicate/i.test(error.message)) existentes++;
  else {
    console.error(`Error con ${ruta}: ${error.message}`);
    process.exitCode = 1;
  }
}
console.log(`Fotos de demostración: ${subidas} subidas, ${existentes} ya existían (${rutas.size} rutas).`);
