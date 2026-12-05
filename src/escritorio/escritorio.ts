// Puente con la app de escritorio (Tauri 2). Los imports de Tauri son dinámicos:
// la versión web no descarga ni ejecuta nada de esto.

/** ¿La app corre dentro del programa de escritorio? Tauri inyecta __TAURI_INTERNALS__ en la ventana. */
export const esEscritorio = (): boolean => '__TAURI_INTERNALS__' in window;

/**
 * Guarda un archivo con el «Guardar como» de Windows (comando guardar_archivo de Rust).
 * Devuelve la ruta completa donde quedó, o null si la persona cancela.
 */
export async function guardarArchivo(nombre: string, datos: Blob): Promise<string | null> {
  const { invoke } = await import('@tauri-apps/api/core');
  const contenido = Array.from(new Uint8Array(await datos.arrayBuffer()));
  return invoke<string | null>('guardar_archivo', { nombre, contenido });
}

/** Abre con el programa predeterminado (Excel) un archivo que guardarArchivo guardó en esta sesión. */
export async function abrirArchivoGuardado(ruta: string): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('abrir_archivo_guardado', { ruta });
}

/**
 * Abre en el navegador la foto firmada de un comprobante (Supabase Storage).
 * Rust valida que sea https, de *.supabase.co y de la carpeta «comprobantes»: cualquier otro enlace se rechaza.
 */
export async function abrirFotoComprobante(url: string): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('abrir_comprobante', { url });
}

/** Versión del programa instalado y sistema operativo (comando info_app de Rust). */
export async function infoApp(): Promise<{ version: string; plataforma: string }> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke('info_app');
}

const EVENTO_GUARDADO = 'escritorio:archivo-guardado';

/** Avisa que se guardó un archivo; lo escucha AvisoArchivoGuardado para mostrar el aviso. */
export function avisarArchivoGuardado(ruta: string): void {
  window.dispatchEvent(new CustomEvent<string>(EVENTO_GUARDADO, { detail: ruta }));
}

/** Escucha los avisos de «archivo guardado». Devuelve cómo dejar de escuchar. */
export function alGuardarArchivo(oyente: (ruta: string) => void): () => void {
  const manejador = (e: Event) => oyente((e as CustomEvent<string>).detail);
  window.addEventListener(EVENTO_GUARDADO, manejador);
  return () => window.removeEventListener(EVENTO_GUARDADO, manejador);
}

/**
 * A dónde vuelven los enlaces de los correos (invitación y «¿Olvidaste tu contraseña?»).
 * En el escritorio la ventana es http://tauri.localhost, que no está en las Redirect URLs
 * de Supabase: ahí se usa la dirección pública de la web (VITE_URL_WEB).
 */
export function urlRestablecer(): string {
  const base = esEscritorio() ? (urlWeb() ?? window.location.origin) : window.location.origin;
  return `${base}/restablecer`;
}

/**
 * Dirección pública de la web (para los QR de las herramientas): en la web, la de la
 * propia página; en el escritorio, VITE_URL_WEB.
 */
export function urlPublica(): string {
  return esEscritorio() ? (urlWeb() ?? window.location.origin) : window.location.origin;
}

/** VITE_URL_WEB sin la barra final, solo si es una dirección https válida. */
function urlWeb(): string | null {
  try {
    const u = new URL(import.meta.env.VITE_URL_WEB as string);
    return u.protocol === 'https:' ? u.origin : null;
  } catch {
    return null;
  }
}
