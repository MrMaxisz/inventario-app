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

// Expediente: un PDF de una página que dice «DOCUMENTO FICTICIO» en cada ruta que usan
// las fichas de demostración (DEMO-A/demo/<archivo>.pdf, ver seeds 02 y 03).
// El PDF es siempre el mismo: su tamaño (PDF_FICTICIO_BYTES) está anotado en esas fichas.
function pdfFicticio() {
  const texto = 'BT /F1 28 Tf 72 700 Td (DOCUMENTO FICTICIO) Tj 0 -32 Td /F1 14 Tf (Solo para la demostracion. No es un documento real.) Tj ET';
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${texto.length} >>\nstream\n${texto}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const posiciones = [];
  objetos.forEach((o, i) => { posiciones.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
const pdf = pdfFicticio();
const ARCHIVOS_EXPEDIENTE = ['planilla-ficticia.pdf', 'plano-ficticio.pdf', 'unifilar-ficticio.pdf'];

const demoA = await supabase.from('proyectos').select('id').eq('codigo', 'DEMO-A').maybeSingle();
if (demoA.error) {
  console.error(`No se pudo leer el Proyecto Demo A: ${demoA.error.message}`);
  process.exit(1);
}
let pdfSubidos = 0;
let pdfExistentes = 0;
for (const archivo of demoA.data ? ARCHIVOS_EXPEDIENTE : []) {
  const ruta = `${demoA.data.id}/demo/${archivo}`;
  const { error } = await supabase.storage.from('expediente').upload(ruta, pdf, { contentType: 'application/pdf', upsert: false });
  if (!error) pdfSubidos++;
  else if (/exists|Duplicate/i.test(error.message)) pdfExistentes++;
  else {
    console.error(`Error con ${ruta}: ${error.message}`);
    process.exitCode = 1;
  }
}
console.log(`PDF del expediente (${pdf.length} bytes): ${pdfSubidos} subidos, ${pdfExistentes} ya existían.`);
