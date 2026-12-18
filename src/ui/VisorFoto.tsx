import { useEffect, useRef, useState, type PointerEvent as EventoPuntero } from 'react';

const MIN = 1;
const MAX = 4;
const limitar = (z: number) => Math.min(MAX, Math.max(MIN, Math.round(z * 100) / 100));

/**
 * Foto a pantalla completa con zoom: pellizcar, doble toque o los botones + y −.
 * Con zoom, la foto se recorre deslizando. Esc o «Cerrar» la cierran.
 */
export function VisorFoto({ url, alt, cerrar, abrirOriginal }: {
  url: string; alt: string; cerrar: () => void; abrirOriginal?: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  // Dedos sobre la foto, para el pellizco.
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const pellizco = useRef<{ distancia: number; zoom: number } | null>(null);

  // Se cierra solo con «Cerrar» o Esc (onCancel). Cerrarlo al desmontar no avisa al padre.
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (!d.open) d.showModal();
    return () => { if (d.open) d.close(); };
  }, []);

  /** Cambia el zoom manteniendo el centro de la vista. */
  function aplicarZoom(nuevo: number) {
    const c = caja.current;
    const z = limitar(nuevo);
    if (!c) { setZoom(z); return; }
    const cx = (c.scrollLeft + c.clientWidth / 2) / zoom;
    const cy = (c.scrollTop + c.clientHeight / 2) / zoom;
    setZoom(z);
    requestAnimationFrame(() => {
      c.scrollLeft = cx * z - c.clientWidth / 2;
      c.scrollTop = cy * z - c.clientHeight / 2;
    });
  }

  function distancia() {
    const [a, b] = [...dedos.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
  function bajar(e: EventoPuntero) {
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dedos.current.size === 2) pellizco.current = { distancia: distancia(), zoom };
  }
  function mover(e: EventoPuntero) {
    if (!dedos.current.has(e.pointerId)) return;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pellizco.current;
    if (p && dedos.current.size === 2 && p.distancia > 0) aplicarZoom(p.zoom * (distancia() / p.distancia));
  }
  function soltar(e: EventoPuntero) {
    dedos.current.delete(e.pointerId);
    if (dedos.current.size < 2) pellizco.current = null;
  }

  return (
    <dialog ref={dialogo} onCancel={(e) => { e.preventDefault(); cerrar(); }} aria-label={alt}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black p-0 text-white backdrop:bg-black">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 px-2 pt-[env(safe-area-inset-top)]">
          <div className="flex items-center gap-1">
            <button type="button" className="grid h-11 w-11 place-items-center rounded-md text-2xl hover:bg-white/10 disabled:opacity-40"
              aria-label="Alejar" disabled={zoom <= MIN} onClick={() => aplicarZoom(zoom - 0.5)}>−</button>
            <span className="num w-12 text-center text-sm" aria-live="polite">{Math.round(zoom * 100)}%</span>
            <button type="button" className="grid h-11 w-11 place-items-center rounded-md text-2xl hover:bg-white/10 disabled:opacity-40"
              aria-label="Acercar" disabled={zoom >= MAX} onClick={() => aplicarZoom(zoom + 0.5)}>+</button>
          </div>
          <div className="flex items-center gap-1">
            {abrirOriginal && (
              <button type="button" className="h-11 rounded-md px-3 text-sm hover:bg-white/10" onClick={abrirOriginal}>Abrir original</button>
            )}
            <button type="button" autoFocus className="h-11 rounded-md bg-white px-4 text-sm font-semibold text-black hover:bg-white/90" onClick={cerrar}>
              Cerrar
            </button>
          </div>
        </div>
        <div ref={caja} className="min-h-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain"
          onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} onPointerLeave={soltar}
          onDoubleClick={() => aplicarZoom(zoom > 1 ? 1 : 2.5)}>
          <img src={url} alt={alt} draggable={false}
            className="mx-auto block h-full max-w-none select-none object-contain"
            style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }} />
        </div>
        <p className="px-4 py-2 text-center text-xs text-white/70 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          Pellizca o toca dos veces para acercar. Con zoom, desliza para recorrer la foto.
        </p>
      </div>
    </dialog>
  );
}
