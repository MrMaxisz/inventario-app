import { useRegisterSW } from 'virtual:pwa-register/react';

// Cada cuánto se revisa si hay una versión publicada (la app puede quedar abierta todo el día).
const REVISAR_CADA = 60 * 60 * 1000;

/**
 * Aviso cuando se publica una versión nueva. No se recarga sola: alguien puede
 * estar a mitad de una entrada con foto. La persona actualiza cuando termine.
 */
export function AvisoVersionNueva() {
  const {
    needRefresh: [hayNueva, setHayNueva],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      if (!registro) return;
      const revisar = () => {
        if (navigator.onLine) void registro.update();
      };
      setInterval(revisar, REVISAR_CADA);
      // Al volver a la app (otra pestaña, el teléfono desbloqueado) también se revisa.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') revisar();
      });
    },
  });

  function actualizar() {
    // Lo normal: la versión nueva toma el control y la página se recarga sola.
    // Si la página aún no estaba bajo el service worker (primera visita), se recarga a mano.
    if (!navigator.serviceWorker.controller) return window.location.reload();
    void updateServiceWorker(true);
    setTimeout(() => window.location.reload(), 4000);
  }

  if (!hayNueva) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-lg border border-tinta bg-tinta px-4 py-3 text-sm text-white shadow-lg md:bottom-4">
      <span className="flex-1">Hay una versión nueva de la app. Termina lo que estás registrando y actualiza.</span>
      <span className="flex gap-2">
        <button type="button" className="rounded-md px-2 py-1 text-white/80 hover:text-white" onClick={() => setHayNueva(false)}>Después</button>
        <button type="button" className="rounded-md bg-acento px-3 py-1 font-semibold text-tinta hover:bg-acento-oscuro" onClick={actualizar}>Actualizar</button>
      </span>
    </div>
  );
}
