import { useMemo } from 'react';
import { encode } from 'uqr';

/** Código QR como SVG (sin imágenes ni servicios externos). */
export function Qr({ texto, className, titulo }: { texto: string; className?: string; titulo?: string }) {
  const { tam, d } = useMemo(() => {
    const qr = encode(texto, { ecc: 'M', border: 2 });
    let ruta = '';
    qr.data.forEach((fila, y) => fila.forEach((negro, x) => { if (negro) ruta += `M${x} ${y}h1v1h-1z`; }));
    return { tam: qr.size, d: ruta };
  }, [texto]);
  return (
    <svg viewBox={`0 0 ${tam} ${tam}`} className={className} role="img" aria-label={titulo ?? 'Código QR'} shapeRendering="crispEdges">
      <rect width={tam} height={tam} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
