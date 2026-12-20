import { useId, useMemo, useState } from 'react';
import type { MaterialCatalogo } from '../lib/catalogo';
import { fmtCantidad } from '../lib/formato';

type Props = {
  materiales: MaterialCatalogo[];
  /** Materiales que ya están en el formulario (no se vuelven a ofrecer). */
  excluir: Set<string>;
  existencias?: Map<string, number>;
  alElegir: (m: MaterialCatalogo) => void;
  etiqueta?: string;
};

/** Buscador de materiales por nombre, código o código del proveedor. Muestra hasta 8 resultados. */
export function SelectorMaterial({ materiales, excluir, existencias, alElegir, etiqueta = 'Agregar material' }: Props) {
  const [texto, setTexto] = useState('');
  const [activo, setActivo] = useState(0);
  const idLista = useId();

  const resultados = useMemo(() => {
    const t = texto.trim().toLowerCase();
    if (!t) return [];
    const palabras = t.split(/\s+/);
    return materiales
      .filter((m) => !excluir.has(m.id))
      .filter((m) => {
        const hay = `${m.codigo} ${m.descripcion} ${m.categoria} ${m.codigos}`.toLowerCase();
        return palabras.every((p) => hay.includes(p));
      })
      .slice(0, 8);
  }, [texto, materiales, excluir]);

  function elegir(m: MaterialCatalogo) {
    alElegir(m);
    setTexto('');
    setActivo(0);
  }

  return (
    <div className="relative grid gap-1">
      <label className="etiqueta" htmlFor={`${idLista}-buscar`}>{etiqueta}</label>
      <input
        id={`${idLista}-buscar`}
        className="campo"
        placeholder="Escribe el nombre o código…"
        autoComplete="off"
        role="combobox"
        aria-expanded={resultados.length > 0}
        aria-controls={idLista}
        aria-activedescendant={resultados[activo] ? `${idLista}-${activo}` : undefined}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setActivo(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActivo((a) => Math.min(a + 1, resultados.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActivo((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && resultados[activo]) {
            e.preventDefault();
            elegir(resultados[activo]);
          } else if (e.key === 'Escape') {
            setTexto('');
          }
        }}
      />
      {texto.trim() && (
        <ul id={idLista} role="listbox" className="tarjeta absolute top-full z-30 mt-1 max-h-80 w-full overflow-y-auto shadow-lg">
          {resultados.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-tenue">Ningún material coincide. Si es nuevo, pídele a Compras que lo agregue al catálogo.</li>
          ) : (
            resultados.map((m, i) => (
              <li
                key={m.id}
                id={`${idLista}-${i}`}
                role="option"
                aria-selected={i === activo}
                className={`grid cursor-pointer gap-0.5 px-3 py-2 ${i === activo ? 'bg-suave' : ''}`}
                onMouseEnter={() => setActivo(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  elegir(m);
                }}
              >
                <span className="font-medium">{m.descripcion}</span>
                <span className="text-xs text-tenue">
                  <span className="font-mono">{m.codigo}</span> · {m.categoria}{m.codigos && <> · {m.codigos}</>}
                  {existencias && <> · hay {fmtCantidad(existencias.get(m.id) ?? 0, m.unidad_base)}</>}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
