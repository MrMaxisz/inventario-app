# Brief 02 · Kimi · Interfaz en el escritorio

Lee primero `docs/escritorio/00-contrato.md`. La app es React 19 + TypeScript + Vite + Tailwind 4, con Supabase. Trabaja con el estilo del código existente: comentarios cortos en español, clases de `src/index.css` (`boton`, `boton-principal`, `tarjeta`, `text-tenue`…) y componentes de `src/ui/Estados.tsx` (`Aviso`).

## Tarea

1. **`src/escritorio/escritorio.ts`** (nuevo):
   - `esEscritorio(): boolean`, con `'__TAURI_INTERNALS__' in window`.
   - `guardarArchivo(nombre: string, datos: Blob): Promise<string | null>`, con `invoke('guardar_archivo', { nombre, contenido: Array.from(new Uint8Array(await datos.arrayBuffer())) })`.
   - `abrirArchivoGuardado(ruta: string)`.
   - `abrirEnlaceExterno(url: string)`, con `openUrl` de `@tauri-apps/plugin-opener`, solo para `https:`.
   - `infoApp()`.

   Importa `@tauri-apps/api/core` y el plugin de forma **dinámica** (`await import(...)`), para que la versión web no cargue nada de Tauri.
2. **`src/lib/excel.ts`:** en el escritorio, en vez de `toFile(archivo)`, genera el `Blob` (`writeExcelFile(...).toBlob()`) y llama a `guardarArchivo`. Si se guardó, avisa con el paso 3. Si la persona canceló, no hace nada. En la web todo sigue igual.
3. **Aviso «Archivo guardado»** (`src/escritorio/AvisoArchivoGuardado.tsx`, nuevo):
   - Un aviso fijo abajo, parecido a `src/pwa/AvisoVersionNueva.tsx`, con el texto «Guardado en <ruta>» y los botones «Abrir» (`abrirArchivoGuardado`) y «Cerrar».
   - Comunícalo desde `excel.ts` con un evento simple (`window.dispatchEvent(new CustomEvent(...))` o un pequeño store con `useSyncExternalStore`).
   - Renderízalo en `src/main.tsx` solo si `esEscritorio()`.
4. **PWA fuera del escritorio:**
   - En `src/main.tsx`, no renders `<AvisoVersionNueva />` si `esEscritorio()`.
   - En `src/pwa/AyudaInstalar.tsx`, no muestres la tarjeta «Instala la app» si `esEscritorio()`.
   - Comprueba que `virtual:pwa-register/react` no rompa la compilación con la PWA desactivada. Si rompe, carga `AvisoVersionNueva` con `lazy()` solo en la web.
5. **Enlaces de los correos:** busca dónde se arma `redirectTo` o `volver_a`, por ejemplo en `src/usuarios/api.ts` y en «¿Olvidaste tu contraseña?» dentro de `src/auth/`. En el escritorio usa `import.meta.env.VITE_URL_WEB + '/restablecer'`; en la web, igual que hoy (`location.origin`). Agrega `VITE_URL_WEB=` a `.env.example`, con un comentario en español.
6. **Enlaces externos:** si hay `<a target="_blank">` hacia fuera de la app, en el escritorio deben abrir el navegador con `abrirEnlaceExterno`. Si no hay ninguno, dilo en el informe.

## Cómo probar

Desde la raíz del repo, sin errores:

```
npx tsc -b
npm run build
```

Y con la PWA desactivada (PowerShell):

```
$env:TAURI_ENV_PLATFORM='windows'; npx vite build; Remove-Item Env:TAURI_ENV_PLATFORM
```

No corras `tauri dev` ni `tauri build`: eso lo hace Claude.

## No toques

Nada fuera de `src/escritorio/**`, `src/lib/excel.ts`, `src/main.tsx`, `src/pwa/**`, `src/usuarios/api.ts`, `src/auth/**` y `.env.example`. **No abras** `.env.local` ni `.env.nube.local`.
