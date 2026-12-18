// Compila la app con la configuración de la nube (.env.nube.local) y la publica
// en Cloudflare Pages con Wrangler.
//
// `npm run publicar:real` (o `--real`) publica la app de trabajo con datos reales:
// usa .env.real.local y exige PAGES_PROYECTO, para no publicarla por error en la demo.
//
// El proyecto de Pages sale de PAGES_PROYECTO en .env.nube.local (o de la
// variable de entorno del mismo nombre). Si no está, se usa el de la demo.
// Así, al pasar a las cuentas de la empresa solo cambia ese archivo.
// `npm run publicar -- --simular` muestra a dónde publicaría, sin compilar ni subir nada.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const DEMO = 'inventario-demo';
const REAL = process.argv.includes('--real');
const ARCHIVO = REAL ? '.env.real.local' : '.env.nube.local';
const MODO = REAL ? 'real' : 'nube';

function leerEnvNube() {
  if (!existsSync(ARCHIVO)) return {};
  const valores = {};
  for (const linea of readFileSync(ARCHIVO, 'utf8').split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) valores[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return valores;
}

const env = leerEnvNube();
const proyecto = process.env.PAGES_PROYECTO || env.PAGES_PROYECTO || (REAL ? '' : DEMO);
if (REAL && (!proyecto || proyecto === DEMO)) {
  console.error('Para la app real, pon en .env.real.local un PAGES_PROYECTO distinto de la demo.');
  process.exit(1);
}
if (!/^[a-z0-9][a-z0-9-]{0,57}$/.test(proyecto)) {
  console.error(`PAGES_PROYECTO no es un nombre válido de proyecto de Pages: «${proyecto}».`);
  process.exit(1);
}
if (!env.VITE_SUPABASE_URL) {
  console.error(`Falta ${ARCHIVO} con VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (ver docs/08-despliegue.md).`);
  process.exit(1);
}

const correr = (comando) => execSync(comando, { stdio: 'inherit' });
console.log(`Proyecto de Supabase: ${env.VITE_SUPABASE_URL}`);
console.log(`Proyecto de Pages:    ${proyecto}${proyecto === DEMO ? ' (demo)' : REAL ? ' (datos reales)' : ''}`);
// `npm run publicar -- --simular` solo muestra a dónde publicaría.
if (process.argv.includes('--simular')) process.exit(0);
correr('npx tsc -b');
correr(`npx vite build --mode ${MODO}`);
correr(`npx --yes wrangler@4 pages deploy dist --project-name ${proyecto} --branch main --commit-dirty=true`);
