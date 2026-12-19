import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { validas, type Coordenadas } from './coordenadas';

// Mapa de OpenStreetMap (gratis, sin clave). Política de uso de sus servidores:
// mapas con atribución visible y búsquedas solo cuando la persona toca «Buscar»
// (nada de buscar letra por letra).
const TESELAS = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATRIBUCION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const BUSCADOR = 'https://nominatim.openstreetmap.org/search';
// Centro de El Salvador, para cuando la obra todavía no tiene punto.
const CENTRO_INICIAL: L.LatLngTuple = [13.7, -89.0];

const PIN = L.divIcon({
  className: 'pin-obra',
  html: '<svg viewBox="0 0 24 32" width="30" height="40" aria-hidden="true"><path d="M12 31s10-11.2 10-19A10 10 0 0 0 2 12c0 7.8 10 19 10 19z" fill="#e5a019" stroke="#1c2631" stroke-width="1.5"/><circle cx="12" cy="12" r="3.6" fill="#1c2631"/></svg>',
  iconSize: [30, 40],
  iconAnchor: [15, 39],
});

/**
 * Mapa de la obra. Con «cambiar», se puede tocar el mapa o arrastrar el punto
 * para moverlo; sin él, solo muestra dónde está.
 */
export function MapaObra({ coords, cambiar, alto = 'h-72' }: {
  coords: Coordenadas | null;
  cambiar?: (c: Coordenadas) => void;
  alto?: string;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const marcador = useRef<L.Marker | null>(null);
  const cambiarRef = useRef(cambiar);
  cambiarRef.current = cambiar;
  const editable = !!cambiar;

  // Crea el mapa una sola vez.
  useEffect(() => {
    if (!contenedor.current) return;
    // Solo para ver, en el celular el mapa no se arrastra con un dedo: así la página sigue bajando
    // al deslizar encima (se acerca con los botones + y −).
    const m = L.map(contenedor.current, { scrollWheelZoom: editable, dragging: editable || !L.Browser.mobile, attributionControl: true });
    m.attributionControl.setPrefix(false);
    L.tileLayer(TESELAS, { maxZoom: 19, attribution: ATRIBUCION }).addTo(m);
    m.setView(coords ? [coords.latitud, coords.longitud] : CENTRO_INICIAL, coords ? 16 : 8);
    if (editable) {
      m.on('click', (e: L.LeafletMouseEvent) => {
        const c = validas(e.latlng.lat, e.latlng.lng);
        if (c) cambiarRef.current?.(c);
      });
    }
    mapa.current = m;
    // El contenedor puede cambiar de tamaño al abrir el formulario.
    const observador = new ResizeObserver(() => m.invalidateSize());
    observador.observe(contenedor.current);
    return () => {
      observador.disconnect();
      m.remove();
      mapa.current = null;
      marcador.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pone o mueve el punto cuando cambian las coordenadas.
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    if (!coords) {
      marcador.current?.remove();
      marcador.current = null;
      return;
    }
    const punto: L.LatLngTuple = [coords.latitud, coords.longitud];
    if (!marcador.current) {
      marcador.current = L.marker(punto, { icon: PIN, draggable: editable, keyboard: false, title: 'Ubicación de la obra' }).addTo(m);
      if (editable) {
        marcador.current.on('dragend', () => {
          const p = marcador.current!.getLatLng();
          const c = validas(p.lat, p.lng);
          if (c) cambiarRef.current?.(c);
        });
      }
    } else {
      marcador.current.setLatLng(punto);
    }
    // Si el mapa está lejos (todo el país) se acerca al punto para poder afinarlo;
    // si ya está cerca, solo se centra cuando el punto queda fuera de la vista.
    if (m.getZoom() < 15) m.setView(punto, 17);
    else if (!m.getBounds().pad(-0.2).contains(punto)) m.panTo(punto);
  }, [coords, editable]);

  return (
    <div
      ref={contenedor}
      className={`${alto} w-full overflow-hidden rounded-lg border border-linea`}
      role="application"
      aria-label={editable ? 'Mapa: toca para poner la ubicación de la obra o arrastra el punto' : 'Mapa con la ubicación de la obra'}
    />
  );
}

type Resultado = { nombre: string; coords: Coordenadas };

/** Buscador de lugares por nombre (OpenStreetMap). Busca solo al tocar «Buscar». */
export function BuscarLugar({ elegir }: { elegir: (r: Resultado) => void }) {
  const [texto, setTexto] = useState('');
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function buscar() {
    const q = texto.trim();
    if (q.length < 3) return setAviso('Escribe al menos 3 letras.');
    setBuscando(true);
    setAviso(null);
    try {
      const url = new URL(BUSCADOR);
      url.searchParams.set('q', q);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('limit', '6');
      url.searchParams.set('accept-language', 'es');
      // Da prioridad a Centroamérica sin excluir el resto.
      url.searchParams.set('viewbox', '-92.3,17.9,-82.5,7.1');
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(String(r.status));
      const datos = (await r.json()) as { display_name: string; lat: string; lon: string }[];
      const lista = datos
        .map((d) => ({ nombre: d.display_name, coords: validas(Number(d.lat), Number(d.lon)) }))
        .filter((d): d is Resultado => d.coords !== null);
      setResultados(lista);
      if (!lista.length) setAviso('No encontré ese lugar. Prueba con otro nombre (colonia, municipio) o toca el mapa en el punto exacto.');
    } catch {
      setAviso('No se pudo buscar en este momento. Toca el mapa en el punto exacto o inténtalo de nuevo.');
    } finally {
      setBuscando(false);
    }
  }

  return (
    <div className="grid gap-2">
      {/* No es un <form>: está dentro del formulario de datos. */}
      <div className="flex gap-2">
        <input
          id="buscar-lugar"
          className="campo min-w-0 flex-1"
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          // Enter busca (y no envía el formulario de datos).
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void buscar(); } }}
          placeholder="Buscar lugar: colonia, calle, municipio…"
          aria-label="Buscar lugar por nombre"
        />
        <button type="button" className="boton" onClick={() => void buscar()} disabled={buscando}>
          {buscando ? 'Buscando…' : 'Buscar'}
        </button>
      </div>
      {aviso && <p className="text-sm text-alerta">{aviso}</p>}
      {resultados && resultados.length > 0 && (
        <ul className="grid gap-1" aria-label="Resultados de la búsqueda">
          {resultados.map((r) => (
            <li key={`${r.coords.latitud},${r.coords.longitud}`}>
              <button
                type="button"
                className="w-full rounded-md border border-linea px-3 py-2 text-left text-sm hover:border-tinta"
                onClick={() => { elegir(r); setResultados(null); }}
              >
                {r.nombre}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
