import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { leerNumero } from '../catalogo/api';
import { mensajeDeError } from '../lib/errores';
import { useEnLinea } from '../lib/useEnLinea';
import {
  fmtCantidad, fmtCostoUnitario, fmtFechaHora, fmtNumero, fmtUsd, nombreTipoMovimiento, presentacion,
} from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Llave, Pill, Vacio } from '../ui/Estados';

const LIMITE_KARDEX = 200;

export function Material() {
  const { materialId } = useParams();
  const proyecto = useProyecto();
  const clave = ['material', proyecto.id, materialId];
  useCambiosEnVivo(proyecto.id, ['saldos', 'movimientos', 'minimos_proyecto'], [clave]);

  const datos = useQuery({
    queryKey: clave,
    enabled: !!materialId,
    queryFn: async () => {
      const [material, alternas, existencia, valor, kardex, proveedores, minimo] = await Promise.all([
        supabase.from('materiales').select('*').eq('id', materialId!).maybeSingle(),
        supabase.from('material_unidades').select('unidad, factor').eq('material_id', materialId!),
        supabase.from('v_existencias').select('cantidad, bajo_minimo').eq('proyecto_id', proyecto.id).eq('material_id', materialId!).maybeSingle(),
        supabase.from('v_existencias_valor').select('valor, costo_promedio').eq('proyecto_id', proyecto.id).eq('material_id', materialId!).maybeSingle(),
        supabase.from('v_kardex').select('*').eq('proyecto_id', proyecto.id).eq('material_id', materialId!)
          .order('fecha', { ascending: false }).order('numero', { ascending: false }).limit(LIMITE_KARDEX),
        // Vacío si la persona no es de Compras ni ve costos.
        supabase.from('material_proveedores').select('sku, precio_lista, unidad, fecha_precio, proveedor:proveedores(nombre)').eq('material_id', materialId!),
        supabase.from('minimos_proyecto').select('stock_minimo').eq('proyecto_id', proyecto.id).eq('material_id', materialId!).maybeSingle(),
      ]);
      for (const r of [material, alternas, existencia, valor, kardex, proveedores, minimo]) if (r.error) throw r.error;
      const lineas = (kardex.data ?? []).map((k) => k.linea_id!);
      let costos = new Map<string, { costo: number; valor: number; estimado: boolean }>();
      if (proyecto.permisos.verCostos && lineas.length) {
        const c = await supabase.from('v_kardex_costo').select('linea_id, costo_unitario_base, valor, costo_estimado, costo_real, ajuste_valorizacion').in('linea_id', lineas);
        if (c.error) throw c.error;
        costos = new Map(c.data.map((x) => [x.linea_id!, {
          costo: Number(x.costo_real ?? x.costo_unitario_base), valor: Number(x.valor) + Number(x.ajuste_valorizacion ?? 0), estimado: !!x.costo_estimado && x.costo_real == null,
        }]));
      }
      return {
        material: material.data,
        alternas: (alternas.data ?? []).map((a) => ({ unidad: a.unidad, factor: Number(a.factor) })),
        cantidad: Number(existencia.data?.cantidad ?? 0),
        bajoMinimo: !!existencia.data?.bajo_minimo,
        minimoPropio: minimo.data ? Number(minimo.data.stock_minimo) : null,
        valor: valor.data,
        kardex: kardex.data ?? [],
        costos,
        proveedores: proveedores.data ?? [],
      };
    },
  });

  if (datos.isPending) return <Cargando />;
  if (datos.isError) return <ErrorDeCarga error={datos.error} reintentar={() => void datos.refetch()} />;
  const d = datos.data;
  if (!d.material) return <Vacio titulo="Material no encontrado" />;
  const m = d.material;
  const pres = presentacion(d.cantidad, d.alternas);

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <Link to=".." relative="path" className="text-sm text-tenue hover:text-tinta">← Inventario</Link>
        <h1 className="text-2xl font-bold text-balance">{m.descripcion}</h1>
        <p className="font-mono text-sm text-tenue">{m.codigo} · {m.categoria}</p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="grid gap-3 xl:order-2 xl:content-start">
          <div className="tarjeta grid gap-2 p-4">
            <span className="text-sm text-tenue">Existencia en este proyecto</span>
            <span className="num text-3xl font-bold">{fmtCantidad(d.cantidad, m.unidad_base)}</span>
            {pres && <span className="text-sm">= {pres}</span>}
            <MinimoProyecto materialId={m.id} unidad={m.unidad_base} catalogo={Number(m.stock_minimo)}
              propio={d.minimoPropio} bajoMinimo={d.bajoMinimo} clave={clave} />
            {d.alternas.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {d.alternas.map((a) => <span key={a.unidad} className="chip">1 {a.unidad} = {fmtNumero(a.factor)} {m.unidad_base}</span>)}
              </div>
            )}
            {proyecto.permisos.verCostos && d.valor && (
              <div className="grid gap-0.5 border-t border-linea pt-2 text-sm">
                <span>Costo promedio <b className="num">{fmtCostoUnitario(Number(d.valor.costo_promedio))}</b> por {m.unidad_base} <Llave /></span>
                <span>Valor en bodega <b className="num">{fmtUsd(Number(d.valor.valor))}</b> <Llave /></span>
              </div>
            )}
          </div>

          {d.proveedores.length > 0 && (
            <div className="tarjeta grid gap-2 p-4">
              <h2 className="text-sm font-semibold">Proveedores y SKU <Llave /></h2>
              <ul className="grid gap-1.5 text-sm">
                {d.proveedores.map((p, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="min-w-0">{p.proveedor?.nombre}<span className="block font-mono text-xs text-tenue">SKU {p.sku ?? '—'}</span></span>
                    <span className="num shrink-0 text-right">{fmtUsd(Number(p.precio_lista))}<span className="block text-xs text-tenue">por {p.unidad}</span></span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-tenue">Precio de lista: solo referencia. La compra se hace a precio negociado.</p>
            </div>
          )}
        </section>

        <section className="grid content-start gap-2 xl:order-1">
          <h2 className="font-semibold">Kardex</h2>
          {d.kardex.length === 0 ? (
            <Vacio titulo="Sin movimientos">Este material todavía no tiene movimientos en el proyecto.</Vacio>
          ) : (
            <>
              <ul className="tarjeta divide-y divide-linea md:hidden">
                {d.kardex.map((k) => {
                  const c = d.costos.get(k.linea_id!);
                  return (
                    <li key={k.linea_id} className="grid gap-0.5 px-3 py-2.5 text-sm">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-semibold">{nombreTipoMovimiento(k.tipo!)} <span className="font-mono text-xs text-tenue">#{k.numero}</span></span>
                        <span className={`num font-mono ${Number(k.delta_base) < 0 ? 'text-error' : 'text-ok'}`}>
                          {Number(k.delta_base) > 0 ? '+' : '−'}{fmtCantidad(Math.abs(Number(k.delta_base)), m.unidad_base)}
                        </span>
                      </div>
                      <span className="text-tenue">{fmtFechaHora(k.fecha)} · {detalle(k)}</span>
                      {k.frente && <span className="text-tenue">Frente: {k.frente}</span>}
                      <span className="flex justify-between text-tenue">
                        <span>Saldo {fmtCantidad(Number(k.saldo_base), m.unidad_base)}</span>
                        {c && <span className="num">{fmtCostoUnitario(c.costo)}{c.estimado && ' (estimado)'}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="tarjeta hidden overflow-x-auto md:block">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-tenue">
                    <tr className="border-b border-linea">
                      <th className="px-3 py-2 font-medium">Fecha</th>
                      <th className="px-3 py-2 font-medium">Movimiento</th>
                      <th className="px-3 py-2 font-medium">Documento / destino</th>
                      <th className="px-3 py-2 font-medium">Registró</th>
                      <th className="px-3 py-2 text-right font-medium">Entra</th>
                      <th className="px-3 py-2 text-right font-medium">Sale</th>
                      <th className="px-3 py-2 text-right font-medium">Saldo</th>
                      {proyecto.permisos.verCostos && <th className="px-3 py-2 text-right font-medium">Costo <Llave /></th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-linea">
                    {d.kardex.map((k) => {
                      const c = d.costos.get(k.linea_id!);
                      const delta = Number(k.delta_base);
                      return (
                        <tr key={k.linea_id} className="align-top">
                          <td className="whitespace-nowrap px-3 py-2 text-tenue">{fmtFechaHora(k.fecha)}</td>
                          <td className="px-3 py-2">
                            {nombreTipoMovimiento(k.tipo!)} <span className="font-mono text-xs text-tenue">#{k.numero}</span>
                            {k.requiere_revision && <span className="ml-1"><Pill tipo="alerta">Revisar</Pill></span>}
                          </td>
                          <td className="px-3 py-2 text-tenue">{detalle(k)}{k.frente && <span className="block text-xs">Frente: {k.frente}</span>}</td>
                          <td className="px-3 py-2 text-tenue">{k.registrado_por_nombre}</td>
                          <td className="num whitespace-nowrap px-3 py-2 text-right font-mono">{delta > 0 ? fmtNumero(delta) : ''}</td>
                          <td className="num whitespace-nowrap px-3 py-2 text-right font-mono">{delta < 0 ? fmtNumero(-delta) : ''}</td>
                          <td className="num whitespace-nowrap px-3 py-2 text-right font-mono">{fmtNumero(Number(k.saldo_base))}</td>
                          {proyecto.permisos.verCostos && (
                            <td className="num whitespace-nowrap px-3 py-2 text-right">{c ? `${fmtCostoUnitario(c.costo)}${c.estimado ? ' (est.)' : ''}` : '—'}</td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {d.kardex.length === LIMITE_KARDEX && <p className="text-sm text-tenue">Se muestran los últimos {LIMITE_KARDEX} movimientos.</p>}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

type FilaKardex = {
  tipo: string | null; documento_tipo: string | null; documento_numero: string | null; numero_oc: string | null;
  proveedor: string | null; destino: string | null; ubicacion_obra: string | null; persona: string | null; motivo: string | null;
};

function detalle(k: FilaKardex): string {
  switch (k.tipo) {
    case 'entrada':
    case 'compra_urgente':
      return [k.documento_numero ?? k.numero_oc, k.proveedor].filter(Boolean).join(' · ');
    case 'salida':
    case 'devolucion':
      return [k.ubicacion_obra ?? k.destino, k.persona && `${k.tipo === 'salida' ? 'retiró' : 'devolvió'} ${k.persona}`].filter(Boolean).join(' · ');
    default:
      return k.motivo ?? k.destino ?? '';
  }
}

/** Quién puede cambiar el mínimo del proyecto (la base lo vuelve a comprobar). */
const ROLES_MINIMO = ['gerente', 'compras', 'bodeguero', 'residente'];

function MinimoProyecto({ materialId, unidad, catalogo, propio, bajoMinimo, clave }: {
  materialId: string; unidad: string; catalogo: number; propio: number | null; bajoMinimo: boolean; clave: unknown[];
}) {
  const proyecto = useProyecto();
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const puede = proyecto.estado === 'activo'
    && (proyecto.permisos.esAdmin || ROLES_MINIMO.includes(proyecto.permisos.rol ?? ''));
  const vigente = propio ?? catalogo;

  async function guardar(minimo: number | null) {
    if (!enLinea || ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      const r = await supabase.rpc('fijar_minimo_proyecto', { p_proyecto: proyecto.id, p_material: materialId, p_minimo: minimo! });
      if (r.error) throw r.error;
      await Promise.all([
        qc.invalidateQueries({ queryKey: clave }),
        qc.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
      ]);
      setEditando(false);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const n = leerNumero(valor);
    if (n === null || n < 0) { setError('Escribe un número de 0 en adelante.'); return; }
    void guardar(n);
  }

  return (
    <div className="grid gap-1.5 text-sm">
      <span className="text-tenue">
        Mínimo en este proyecto: <b className="num text-tinta">{fmtCantidad(vigente, unidad)}</b>{' '}
        {bajoMinimo && <Pill tipo="alerta">Bajo mínimo</Pill>}
      </span>
      <span className="text-xs text-tenue">
        {propio === null
          ? 'Es el del catálogo, el mismo para todas las obras.'
          : `Propio de este proyecto. El del catálogo es ${fmtCantidad(catalogo, unidad)}.`}
      </span>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {puede && !editando && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="boton" disabled={!enLinea || ocupado}
            onClick={() => { setValor(String(vigente)); setError(null); setEditando(true); }}>
            Cambiar mínimo
          </button>
          {propio !== null && (
            <button type="button" className="boton" disabled={!enLinea || ocupado} onClick={() => void guardar(null)}>
              {ocupado ? 'Guardando…' : 'Usar el del catálogo'}
            </button>
          )}
        </div>
      )}
      {puede && editando && (
        <form onSubmit={enviar} className="grid gap-2">
          <label className="grid gap-1">
            <span className="text-xs text-tenue">Mínimo para esta obra, en {unidad}</span>
            <input className="campo num" inputMode="decimal" autoFocus value={valor} onChange={(e) => setValor(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="boton" disabled={ocupado} onClick={() => { setEditando(false); setError(null); }}>Cancelar</button>
            <button type="submit" className="boton-principal" disabled={ocupado || !enLinea}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
          </div>
          {!enLinea && <Aviso>Vuelve a conectarte para guardar.</Aviso>}
        </form>
      )}
    </div>
  );
}
