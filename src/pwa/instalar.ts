import { useSyncExternalStore } from 'react';

// Chrome y Edge (Android y PC) avisan con «beforeinstallprompt» que la app se
// puede instalar. El aviso llega una vez y muy temprano: se guarda aquí, al
// cargar la app, para mostrar el botón «Instalar» cuando haga falta.
type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

let pendiente: EventoInstalar | null = null;
const avisos = new Set<() => void>();
const avisar = () => avisos.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // la app decide dónde ofrecerlo
  pendiente = e as EventoInstalar;
  avisar();
});
window.addEventListener('appinstalled', () => {
  pendiente = null;
  avisar();
});

function suscribir(f: () => void) {
  avisos.add(f);
  return () => avisos.delete(f);
}

/** Evento para instalar con un botón (Chrome/Edge), o null si no está disponible. */
export const usePuedeInstalar = () => useSyncExternalStore(suscribir, () => pendiente, () => null);

export async function instalar(): Promise<boolean> {
  if (!pendiente) return false;
  const evento = pendiente;
  pendiente = null;
  avisar();
  await evento.prompt();
  return (await evento.userChoice).outcome === 'accepted';
}

/** Ya se abrió como app instalada (desde el ícono). */
export const esAppInstalada = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone o iPad: Safari no tiene botón de instalar; se explica cómo hacerlo. */
export const esIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
