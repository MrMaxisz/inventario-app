import { useQuery } from '@tanstack/react-query';
import { fmtCantidad, fmtCostoUnitario, fmtFecha, fmtNumero } from '../lib/formato';
import { supabase } from '../lib/supabase';
import { Cargando, ErrorDeCarga, Llave, Pill, Vacio } from '../ui/Estados';
import { numeroRequisicion } from '../requisiciones/comun';
import type { Material } from './api';

export function PreciosPagados({ material }: { material: Material }) {
  const consulta = useQuery({
    queryKey: ['catalogo', material.id, 'precios-pagados'],
    queryFn: async () => {
      const [historial, resumen] = await Promise.all([
        supabase.rpc('precios_pagados', { p_material: material.id }),
        supabase.rpc('resumen_precios_pagados', { p_material: material.id }).single(),
      ]);
      if (historial.error) throw historial.error;
      if (resumen.error) throw resumen.error;
      return { filas: historial.data ?? [], resumen: resumen.data };
    },
  });
  const datos = consulta.data;
  const resumen = datos?.resumen;
  return (
    <section className="grid gap-3" aria-labelledby="titulo-precios-pagados">
      <h2 id="titulo-precios-pagados" className="text-lg font-semibold">Precios pagados <Llave /></h2>
      {consulta.isPending && <Cargando />}
      {consulta.isError && <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />}
      {datos && !datos.filas.length && <Vacio titulo="Todavía no hay entradas con costo para este material" />}
      {datos && datos.filas.length > 0 && resumen && (
        <>
          <div className="tarjeta grid gap-3 p-4">
            <p className="text-sm">Último precio por {material.unidad_base} <b className="num">{fmtCostoUnitario(resumen.ultimo_precio)}</b>
              {resumen.ultimo_estimado && <> <Pill tipo="alerta">estimado</Pill></>}
              <span className="text-tenue"> · {fmtFecha(resumen.ultima_fecha)} · {resumen.ultimo_proveedor ?? 'Sin proveedor'}</span>
            </p>
            <div>
              <h3 className="text-sm font-semibold">Últimos 12 meses</h3>
              <dl className="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div><dt className="text-tenue">Mínimo</dt><dd className="num font-medium">{fmtCostoUnitario(resumen.minimo)}</dd></div>
                <div><dt className="text-tenue">Máximo</dt><dd className="num font-medium">{fmtCostoUnitario(resumen.maximo)}</dd></div>
                <div><dt className="text-tenue">Promedio ponderado</dt><dd className="num font-medium">{fmtCostoUnitario(resumen.promedio_ponderado)}</dd></div>
                <div><dt className="text-tenue">Compras</dt><dd className="num font-medium">{fmtNumero(resumen.cantidad_compras)}</dd></div>
              </dl>
            </div>
          </div>
          <div className="tarjeta hidden overflow-x-auto md:block" role="region" aria-labelledby="titulo-precios-pagados" tabIndex={0}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-linea text-xs text-tenue">
                <tr>
                  {['Fecha', 'Proyecto', 'Proveedor', 'Cantidad', 'Costo por ' + material.unidad_base, 'Requisición / OC'].map((t) =>
                    <th key={t} scope="col" className="px-3 py-2 font-medium">{t}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {datos.filas.map((p, indice) => (
                  <tr key={indice}>
                    <td className="whitespace-nowrap px-3 py-2">{fmtFecha(p.fecha)}</td>
                    <td className="px-3 py-2">{p.proyecto_codigo} · {p.proyecto_nombre} {p.proyecto_estado === 'archivado' && <Pill>archivado</Pill>}</td>
                    <td className="px-3 py-2">{p.proveedor ?? '—'}</td>
                    <td className="num whitespace-nowrap px-3 py-2">{fmtCantidad(p.cantidad_base, material.unidad_base, true)}</td>
                    <td className="num whitespace-nowrap px-3 py-2">{fmtCostoUnitario(p.costo_unitario_base)} {p.costo_estimado && <Pill tipo="alerta">estimado</Pill>}</td>
                    <td className="px-3 py-2">{p.numero_requisicion != null ? numeroRequisicion(p.numero_requisicion) : '—'} / {p.numero_oc ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="grid gap-2 md:hidden">
            {datos.filas.map((p, indice) => (
              <li key={indice} className="tarjeta grid gap-1 p-3 text-sm">
                <p className="font-semibold">{p.proyecto_codigo} · {p.proyecto_nombre} {p.proyecto_estado === 'archivado' && <Pill>archivado</Pill>}</p>
                <p className="text-tenue">{fmtFecha(p.fecha)} · {p.proveedor ?? 'Sin proveedor'}</p>
                <p>{fmtCantidad(p.cantidad_base, material.unidad_base, true)} · <b className="num">{fmtCostoUnitario(p.costo_unitario_base)}</b> por {material.unidad_base}
                  {p.costo_estimado && <> <Pill tipo="alerta">estimado</Pill></>}
                </p>
                <p className="text-xs text-tenue">Requisición {p.numero_requisicion != null ? numeroRequisicion(p.numero_requisicion) : '—'} · OC {p.numero_oc ?? '—'}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
