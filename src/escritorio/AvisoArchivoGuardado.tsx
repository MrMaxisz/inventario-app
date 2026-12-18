import { useEffect, useState } from 'react';
import { abrirArchivoGuardado, alGuardarArchivo } from './escritorio';

/**
 * Aviso fijo cuando se guarda un Excel desde el escritorio (en la web lo descarga
 * el navegador y ya). «Abrir» lo abre con el programa predeterminado (Excel).
 */
export function AvisoArchivoGuardado() {
  const [ruta, setRuta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => alGuardarArchivo((guardada) => { setRuta(guardada); setError(null); }), []);

  if (!ruta) return null;
  const guardada = ruta;

  async function abrir() {
    try {
      await abrirArchivoGuardado(guardada);
    } catch (e) {
      // Los errores de Rust ya vienen como texto en español.
      setError(typeof e === 'string' ? e : 'No se pudo abrir el archivo.');
    }
  }

  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-lg border border-tinta bg-tinta px-4 py-3 text-sm text-white shadow-lg md:bottom-4">
      <span className="min-w-0 flex-1 break-all">
        Guardado en {guardada}
        {error && <span className="mt-1 block text-alerta-fondo">{error}</span>}
      </span>
      <span className="flex gap-2">
        <button type="button" className="rounded-md px-2 py-1 text-white/80 hover:text-white" onClick={() => setRuta(null)}>Cerrar</button>
        <button type="button" className="rounded-md bg-acento px-3 py-1 font-semibold text-tinta hover:bg-acento-oscuro" onClick={() => void abrir()}>Abrir</button>
      </span>
    </div>
  );
}
