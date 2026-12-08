import { useState } from 'react';
import { useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { fechaExcel, exportarExcel, nombreArchivo, type Columna } from '../lib/excel';
import { mensajeDeError } from '../lib/errores';
import { fmtCantidad, fmtCostoUnitario, fmtFecha, fmtUsd } from '../lib/formato';
import { supabase } from '../lib/supabase';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import type { ProyectoActual } from '../proyectos/proyecto';
import { numeroRequisicion } from './comun';
import { FormularioCotizacion } from './FormularioCotizacion';
import { claveCotizaciones, nombreTransporte, type Cotizacion, type LineaParaCotizar, type Transporte } from './useCotizaciones';

type Props = {
  proyecto: ProyectoActual;
  requisicionId: string;
  numero: number;
  lineas: LineaParaCotizar[];
  consulta: UseQueryResult<Cotizacion[]>;
  editable: boolean;
  enLinea: boolean;
};

type Accion = { tipo: 'agregar' } | { tipo: 'editar' | 'elegir' | 'borrar'; oferta: Cotizacion };

function transporteDe(oferta: Cotizacion) {
  return nombreTransporte[oferta.transporte as Transporte];
}

async function exportarComparativo(archivo: string, ofertas: Cotizacion[], lineas: LineaParaCotizar[]) {
  const columnas: Columna<LineaParaCotizar>[] = [
    { titulo: 'Código', valor: (l) => l.material?.codigo },
    { titulo: 'Material', valor: (l) => l.material?.descripcion },
    { titulo: 'Cantidad', valor: (l) => l.cantidad, formato: 'cantidad' },
    { titulo: 'Unidad', valor: (l) => l.unidad },
  ];
  for (const oferta of ofertas) {
    columnas.push(
      { titulo: `${oferta.proveedor} · Unitario`, valor: (l) => oferta.precios[l.id] ?? 'No cotizó', formato: 'costo' },
      { titulo: `${oferta.proveedor} · Subtotal`, valor: (l) => {
        const precio = oferta.precios[l.id];
        return precio == null ? null : precio * l.cantidad;
      }, formato: 'usd' },
    );
  }
  const resumen: Columna<Cotizacion>[] = [
    { titulo: 'Proveedor', valor: (o) => o.proveedor },
    { titulo: 'Referencia', valor: (o) => o.referencia },
    { titulo: 'Fecha', valor: (o) => fechaExcel(o.fecha) },
    { titulo: 'Válida hasta', valor: (o) => fechaExcel(o.valida_hasta) },
    { titulo: 'Vencida', valor: (o) => o.vencida ? 'Sí' : 'No' },
    { titulo: 'Crédito (días)', valor: (o) => o.credito_dias, formato: 'numero' },
    { titulo: 'Entrega (días)', valor: (o) => o.entrega_dias, formato: 'numero' },
    { titulo: 'Transporte', valor: transporteDe },
    { titulo: 'Subtotal', valor: (o) => o.subtotal_usd, formato: 'usd' },
    { titulo: 'Costo de transporte', valor: (o) => o.transporte_usd, formato: 'usd' },
    { titulo: 'Total', valor: (o) => o.total_usd, formato: 'usd' },
    { titulo: 'Líneas cotizadas', valor: (o) => o.lineas_cotizadas, formato: 'numero' },
    { titulo: 'Líneas totales', valor: (o) => o.lineas_totales, formato: 'numero' },
    { titulo: 'Más barata', valor: (o) => o.mas_barata ? 'Sí' : 'No' },
    { titulo: 'Elegida', valor: (o) => o.elegida ? 'Sí' : 'No' },
    { titulo: 'Motivo de elección', valor: (o) => o.motivo_eleccion },
    { titulo: 'Notas', valor: (o) => o.datos.notas },
  ];
  await exportarExcel(archivo, [
    { nombre: 'Comparativo', columnas, filas: lineas },
    { nombre: 'Ofertas', columnas: resumen, filas: ofertas },
  ]);
}

export function Cotizaciones({ proyecto, requisicionId, numero, lineas, consulta, editable, enLinea }: Props) {
  const queryClient = useQueryClient();
  const [accion, setAccion] = useState<Accion | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ofertas = consulta.data ?? [];
  const mostrarFormulario = editable && (accion?.tipo === 'agregar' || accion?.tipo === 'editar');

  function abrir(nueva: Accion | null) {
    setAccion(nueva);
    setMotivo('');
    setError(null);
    if (nueva) requestAnimationFrame(() => document.getElementById('accion-cotizacion')?.scrollIntoView({ block: 'nearest' }));
  }

  async function actualizar() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: claveCotizaciones(proyecto.id, requisicionId) }),
      queryClient.invalidateQueries({ queryKey: ['presupuesto', proyecto.id, 'frentes'] }),
    ]);
    abrir(null);
  }

  async function confirmar(tipo: 'elegir' | 'borrar', oferta: Cotizacion, justificacion?: string) {
    if (!enLinea || ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      if (tipo === 'elegir') {
        const { error: fallo } = await supabase.rpc('elegir_cotizacion', {
          p_cotizacion: oferta.cotizacion_id, ...(justificacion ? { p_motivo: justificacion } : {}),
        });
        if (fallo) throw fallo;
      } else {
        const { data, error: fallo } = await supabase.from('cotizaciones').delete()
          .eq('id', oferta.cotizacion_id).select('id');
        if (fallo) throw fallo;
        if (!data.length) throw new Error('La cotización ya no se puede borrar. Actualiza el comparativo e inténtalo de nuevo.');
      }
      await actualizar();
    } catch (fallo) {
      setError(mensajeDeError(fallo));
    } finally {
      setOcupado(false);
    }
  }

  async function exportar() {
    setExportando(true);
    setError(null);
    try {
      await exportarComparativo(nombreArchivo('cotizaciones', proyecto.codigo, numeroRequisicion(numero)), ofertas, lineas);
    } catch (fallo) {
      setError(mensajeDeError(fallo));
    } finally {
      setExportando(false);
    }
  }

  return (
    <section className="grid min-w-0 gap-3" aria-labelledby="titulo-cotizaciones">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-cotizaciones" className="font-semibold">Cotizaciones</h2>
        <div className="flex flex-wrap gap-2">
          {proyecto.permisos.exportar && ofertas.length > 0 && (
            <button type="button" className="boton" disabled={exportando} onClick={() => void exportar()}>
              {exportando ? 'Exportando…' : 'Exportar a Excel'}
            </button>
          )}
          {editable && (
            <button type="button" className="boton" disabled={!enLinea || ocupado || !!accion}
              onClick={() => abrir({ tipo: 'agregar' })}>Agregar cotización</button>
          )}
        </div>
      </div>

      {mostrarFormulario && (
        <div id="accion-cotizacion" className="min-w-0 scroll-mt-20">
          <FormularioCotizacion key={accion.tipo === 'editar' ? accion.oferta.cotizacion_id : 'nueva'}
            requisicionId={requisicionId} lineas={lineas} cotizacion={accion.tipo === 'editar' ? accion.oferta : undefined}
            enLinea={enLinea} cancelar={() => abrir(null)} guardada={actualizar} />
        </div>
      )}
      {editable && accion?.tipo === 'elegir' && (
        <form id="accion-cotizacion" className="tarjeta grid scroll-mt-20 gap-2 p-4" onSubmit={(e) => {
          e.preventDefault();
          void confirmar('elegir', accion.oferta, motivo.trim());
        }}>
          <label className="grid gap-1">
            <span className="etiqueta">Motivo para elegir a {accion.oferta.proveedor}</span>
            <textarea autoFocus required className="campo min-h-16" value={motivo}
              placeholder="Crédito, entrega, transporte…" onChange={(e) => setMotivo(e.target.value)} disabled={ocupado} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="boton-principal" disabled={!enLinea || ocupado || !motivo.trim()}>Confirmar elección</button>
            <button type="button" className="boton" disabled={ocupado} onClick={() => abrir(null)}>Cancelar</button>
          </div>
        </form>
      )}
      {editable && accion?.tipo === 'borrar' && (
        <div id="accion-cotizacion" className="tarjeta grid scroll-mt-20 gap-2 p-4">
          <p className="text-sm">¿Borrar la cotización de {accion.oferta.proveedor}?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="boton border-error text-error" disabled={!enLinea || ocupado}
              onClick={() => void confirmar('borrar', accion.oferta)}>Sí, borrar</button>
            <button type="button" className="boton" disabled={ocupado} onClick={() => abrir(null)}>Cancelar</button>
          </div>
        </div>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}

      {consulta.isPending && <Cargando />}
      {consulta.isError && <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />}
      {consulta.isSuccess && ofertas.length === 0 && <Vacio titulo="Todavía no hay cotizaciones" />}
      {ofertas.length > 0 && (
        <div className="tarjeta min-w-0 overflow-x-auto" tabIndex={0} role="region" aria-label="Comparativo de cotizaciones">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-suave text-left">
              <tr>
                <th scope="col" className="min-w-44 p-3">Material solicitado</th>
                {ofertas.map((o) => (
                  <th key={o.cotizacion_id} scope="col" className="min-w-44 border-l border-linea p-3 align-top">
                    {o.proveedor}
                    {o.referencia && <span className="block font-normal text-tenue">{o.referencia}</span>}
                    <div className="mt-1 flex flex-wrap gap-1">
                      {o.mas_barata && <Pill tipo="ok">Más barata</Pill>}
                      {o.elegida && <Pill tipo="ok">Elegida</Pill>}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              {lineas.map((l) => {
                const menor = Math.min(...ofertas.map((o) => o.precios[l.id] ?? Infinity));
                return (
                  <tr key={l.id}>
                    <th scope="row" className="p-3 text-left font-medium">
                      {l.material?.descripcion}
                      <span className="block text-xs font-normal text-tenue">{l.material?.codigo} · {fmtCantidad(l.cantidad, l.unidad)}</span>
                    </th>
                    {ofertas.map((o) => {
                      const precio = o.precios[l.id];
                      return (
                        <td key={o.cotizacion_id} className="num border-l border-linea p-3 align-top">
                          {precio == null ? <span className="text-tenue">No cotizó</span> : (
                            <>
                              <div className={precio === menor ? 'font-semibold text-ok' : ''}>{fmtCostoUnitario(precio)} por {l.unidad}</div>
                              {precio === menor && <span className="sr-only">Menor precio por línea.</span>}
                              <div className="text-xs text-tenue">Subtotal {fmtUsd(precio * l.cantidad)}</div>
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-linea bg-suave">
              <tr>
                <th scope="row" className="p-3 text-left align-top">Resumen por proveedor</th>
                {ofertas.map((o) => (
                  <td key={o.cotizacion_id} className="border-l border-linea p-3 align-top">
                    <dl className="grid gap-1.5">
                      <div className="flex justify-between gap-2"><dt>Subtotal</dt><dd className="num">{fmtUsd(o.subtotal_usd)}</dd></div>
                      <div className="flex justify-between gap-2"><dt>Transporte</dt><dd className="num">{fmtUsd(o.transporte_usd)}</dd></div>
                      <div className="flex justify-between gap-2 font-semibold"><dt>Total</dt><dd className="num">{fmtUsd(o.total_usd)}</dd></div>
                      <div><dt className="sr-only">Cobertura</dt><dd>Cotiza {o.lineas_cotizadas} de {o.lineas_totales} líneas</dd></div>
                      <div><dt className="sr-only">Tipo de transporte</dt><dd>{transporteDe(o)}</dd></div>
                      <div><dt className="sr-only">Crédito</dt><dd>{o.credito_dias === 0 ? 'Contado' : `Crédito de ${o.credito_dias} días`}</dd></div>
                      <div><dt className="sr-only">Entrega</dt><dd>Entrega en {o.entrega_dias === 1 ? '1 día' : `${o.entrega_dias} días`}</dd></div>
                      <div className="flex flex-wrap items-center gap-1">
                        <dt>{o.valida_hasta ? 'Válida hasta' : 'Validez'}</dt>
                        <dd>{o.valida_hasta ? fmtFecha(o.valida_hasta) : 'sin fecha límite'}</dd>
                        {o.vencida && <dd><Pill tipo="alerta">Vencida</Pill></dd>}
                      </div>
                      {o.motivo_eleccion && <div className="break-words"><dt className="font-medium">Motivo de elección</dt><dd>{o.motivo_eleccion}</dd></div>}
                      {o.datos.notas && <div className="break-words"><dt className="font-medium">Notas</dt><dd>{o.datos.notas}</dd></div>}
                    </dl>
                    {editable && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {!o.elegida && (
                          <button type="button" className="boton-principal" aria-label={`Elegir a ${o.proveedor}`}
                            disabled={!enLinea || ocupado || !!accion} onClick={() => o.mas_barata
                              ? void confirmar('elegir', o) : abrir({ tipo: 'elegir', oferta: o })}>Elegir</button>
                        )}
                        <button type="button" className="boton" aria-label={`Editar cotización de ${o.proveedor}`}
                          disabled={!enLinea || ocupado || !!accion} onClick={() => abrir({ tipo: 'editar', oferta: o })}>Editar</button>
                        {!o.elegida && (
                          <button type="button" className="boton text-error" aria-label={`Borrar cotización de ${o.proveedor}`}
                            disabled={!enLinea || ocupado || !!accion} onClick={() => abrir({ tipo: 'borrar', oferta: o })}>Borrar</button>
                        )}
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
