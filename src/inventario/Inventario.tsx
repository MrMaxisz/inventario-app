import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtCantidad, fmtCostoUnitario, fmtUsd, presentacion, type UnidadAlterna } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useProyecto } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Llave, Pill, Vacio } from '../ui/Estados';

export function Inventario() {
  const proyecto = useProyecto();
  const [buscar, setBuscar] = useState('');
  const [categoria, setCategoria] = useState<string | null>(null);
  const [params] = useSearchParams();
  const [soloBajoMinimo, setSoloBajoMinimo] = useState(params.get('bajo') === '1');
  const [verSinExistencia, setVerSinExistencia] = useState(false);

  const clave = ['inventario', proyecto.id];
  useCambiosEnVivo(proyecto.id, ['saldos', 'minimos_proyecto'], [clave]);

  const datos = useQuery({
    queryKey: clave,
    queryFn: async () => {
      const [existencias, valores, alternas] = await Promise.all([
        supabase.from('v_existencias').select('*').eq('proyecto_id', proyecto.id).order('descripcion'),
        // Vacío si la persona no tiene «ver costos»: lo filtra la base, no la pantalla.
        supabase.from('v_existencias_valor').select('material_id, valor, costo_promedio').eq('proyecto_id', proyecto.id),
        supabase.from('material_unidades').select('material_id, unidad, factor'),
      ]);
      if (existencias.error) throw existencias.error;
      if (valores.error) throw valores.error;
      if (alternas.error) throw alternas.error;
      const valorPor = new Map(valores.data.map((v) => [v.material_id, v]));
      const alternasPor = new Map<string, UnidadAlterna[]>();
      for (const a of alternas.data) {
        const lista = alternasPor.get(a.material_id) ?? [];
        lista.push({ unidad: a.unidad, factor: Number(a.factor) });
        alternasPor.set(a.material_id, lista);
      }
      return existencias.data.map((e) => ({
        ...e,
        cantidad: Number(e.cantidad ?? 0),
        valor: valorPor.get(e.material_id!) ?? null,
        presentacion: presentacion(Number(e.cantidad ?? 0), alternasPor.get(e.material_id!) ?? []),
      }));
    },
  });

  const categorias = useMemo(
    () => [...new Set((datos.data ?? []).map((d) => d.categoria!))].sort((a, b) => a.localeCompare(b, 'es')),
    [datos.data],
  );

  const filas = useMemo(() => {
    const texto = buscar.trim().toLowerCase();
    return (datos.data ?? []).filter(
      (d) =>
        // «Bajo mínimo» también muestra lo que se agotó.
        (verSinExistencia || soloBajoMinimo || d.cantidad > 0) &&
        (!categoria || d.categoria === categoria) &&
        (!soloBajoMinimo || d.bajo_minimo) &&
        (!texto || `${d.codigo} ${d.descripcion}`.toLowerCase().includes(texto)),
    );
  }, [datos.data, buscar, categoria, soloBajoMinimo, verSinExistencia]);

  const conCostos = proyecto.permisos.verCostos;
  const totalValor = filas.reduce((s, f) => s + Number(f.valor?.valor ?? 0), 0);
  // Cuenta los bajo mínimo de lo que se está viendo (búsqueda y categoría), agotados incluidos.
  const textoBuscado = buscar.trim().toLowerCase();
  const bajos = (datos.data ?? []).filter((d) =>
    d.bajo_minimo && (!categoria || d.categoria === categoria) &&
    (!textoBuscado || `${d.codigo} ${d.descripcion}`.toLowerCase().includes(textoBuscado))).length;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Inventario</h1>
          <p className="text-sm text-tenue">
            {filas.length} {filas.length === 1 ? 'material' : 'materiales'}{conCostos && datos.data && <> · valor <b className="num">{fmtUsd(totalValor)}</b> <Llave /></>}
            {bajos > 0 && <> · <span className="text-alerta">{bajos} bajo mínimo</span></>}
          </p>
        </div>
        {proyecto.estado === 'activo' && proyecto.permisos.bodega && (
          <Link to={`/p/${proyecto.id}/conteo`} className="boton">Conteo físico</Link>
        )}
      </div>

      {/* Fijo al bajar: en ventanilla se busca un material tras otro sin volver arriba. */}
      <div className="sticky top-(--alto-encabezado,0px) z-10 -mx-4 grid gap-3 border-b border-linea/60 bg-fondo/95 px-4 py-2 backdrop-blur md:top-(--alto-franjas,0px)">
        <div className="relative">
          <input id="buscar-material" enterKeyHint="search" autoComplete="off" className="campo pr-11" placeholder="Buscar material o código…" aria-label="Buscar material o código"
            value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          {buscar && (
            <button type="button" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-tenue hover:text-tinta" aria-label="Limpiar búsqueda"
              onClick={() => { setBuscar(''); document.getElementById('buscar-material')?.focus(); }}>
              <span aria-hidden="true" className="text-lg leading-none">×</span>
            </button>
          )}
        </div>
        <div className="fila-chips" role="group" aria-label="Filtros">
          <button className={`chip ${!categoria ? 'chip-activo' : ''}`} onClick={() => setCategoria(null)}>Todo</button>
          <button className={`chip ${soloBajoMinimo ? 'chip-activo' : ''}`} onClick={() => setSoloBajoMinimo((v) => !v)}>Bajo mínimo</button>
          {categorias.map((c) => (
            <button key={c} className={`chip ${categoria === c ? 'chip-activo' : ''}`} onClick={() => setCategoria(categoria === c ? null : c)}>{c}</button>
          ))}
          <button className={`chip ${verSinExistencia ? 'chip-activo' : ''}`} onClick={() => setVerSinExistencia((v) => !v)}>Incluir agotados</button>
        </div>
      </div>

      {datos.isPending ? (
        <Cargando />
      ) : datos.isError ? (
        <ErrorDeCarga error={datos.error} reintentar={() => void datos.refetch()} />
      ) : filas.length === 0 ? (
        <Vacio titulo="No hay materiales que coincidan">Prueba con otra búsqueda o quita los filtros.</Vacio>
      ) : (
        <>
          {/* Celular: lista */}
          <ul className="tarjeta divide-y divide-linea md:hidden">
            {filas.map((f) => (
              <li key={f.material_id}>
                <Link to={f.material_id!} className="grid gap-0.5 px-3 py-2.5 active:bg-suave">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-semibold">{f.descripcion}</span>
                    <span className="num shrink-0 font-mono">{fmtCantidad(f.cantidad, f.unidad_base!)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-sm text-tenue">
                    <span className="min-w-0 truncate">{f.codigo}{f.presentacion && ` · ${f.presentacion}`}</span>
                    {f.bajo_minimo ? <Pill tipo="alerta">Bajo mínimo ({fmtCantidad(Number(f.stock_minimo), f.unidad_base!)})</Pill>
                      : conCostos && f.valor ? <span className="num">{fmtUsd(Number(f.valor.valor))}</span> : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {/* PC: tabla */}
          <div className="tarjeta hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-tenue">
                <tr className="border-b border-linea">
                  <th className="px-3 py-2 font-medium">Código</th>
                  <th className="px-3 py-2 font-medium">Material</th>
                  <th className="px-3 py-2 font-medium">Categoría</th>
                  <th className="px-3 py-2 text-right font-medium">Existencia</th>
                  <th className="px-3 py-2 font-medium">Presentación</th>
                  <th className="px-3 py-2 text-right font-medium">Mínimo</th>
                  {conCostos && <th className="px-3 py-2 text-right font-medium">Costo prom. <Llave /></th>}
                  {conCostos && <th className="px-3 py-2 text-right font-medium">Valor <Llave /></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {filas.map((f) => (
                  <tr key={f.material_id} className="hover:bg-suave">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-tenue">{f.codigo}</td>
                    <td className="px-3 py-2">
                      <Link to={f.material_id!} className="font-medium hover:underline">{f.descripcion}</Link>
                      {f.bajo_minimo && <span className="ml-2"><Pill tipo="alerta">Bajo mínimo</Pill></span>}
                    </td>
                    <td className="px-3 py-2 text-tenue">{f.categoria}</td>
                    <td className="num whitespace-nowrap px-3 py-2 text-right font-mono">{fmtCantidad(f.cantidad, f.unidad_base!)}</td>
                    <td className="px-3 py-2 text-tenue">{f.presentacion ?? '—'}</td>
                    <td className="num whitespace-nowrap px-3 py-2 text-right text-tenue">{fmtCantidad(Number(f.stock_minimo), f.unidad_base!)}</td>
                    {conCostos && <td className="num whitespace-nowrap px-3 py-2 text-right">{f.valor ? fmtCostoUnitario(Number(f.valor.costo_promedio)) : '—'}</td>}
                    {conCostos && <td className="num whitespace-nowrap px-3 py-2 text-right">{f.valor ? fmtUsd(Number(f.valor.valor)) : '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
