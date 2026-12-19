import { useState, type ReactNode } from 'react';
import { PartidaDelRegistro } from '../presupuesto/Partidas';
import { Link, useLocation, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtCantidad, fmtCostoUnitario, fmtFecha, fmtFechaHora, fmtUsd } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useEnLinea } from '../lib/useEnLinea';
import { useSesion } from '../auth/sesion';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { FotoComprobante } from '../movimientos/DetalleMovimiento';
import { numeroMovimiento } from '../movimientos/Movimientos';
import { PillEstadoCompra, numeroCompra, puedeDecidirCompras } from './ComprasUrgentes';

const DOCUMENTO: Record<string, string> = { ccf: 'CCF', factura: 'Factura', remision: 'Remisión', ticket: 'Ticket', otro: 'Documento' };

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-tenue">{etiqueta}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export function DetalleCompraUrgente() {
  const { compraId } = useParams();
  const proyecto = useProyecto();
  const { perfil } = useSesion();
  const queryClient = useQueryClient();
  const enLinea = useEnLinea();
  const recien = (useLocation().state as { recien?: boolean } | null)?.recien;
  const raiz = `/p/${proyecto.id}`;

  const clave = ['urgentes', proyecto.id, 'detalle', compraId];
  useCambiosEnVivo(proyecto.id, ['compras_urgentes'], [clave]);

  const datos = useQuery({
    queryKey: clave,
    queryFn: async () => {
      const [compra, lineas, movimiento] = await Promise.all([
        supabase
          .from('compras_urgentes')
          .select(`*, proveedor:proveedores(nombre),
            comprador:perfiles!compras_urgentes_comprado_por_fkey(nombre),
            decisor:perfiles!compras_urgentes_decidido_por_fkey(nombre)`)
          .eq('id', compraId!)
          .eq('proyecto_id', proyecto.id)
          .maybeSingle(),
        // Las líneas (con costos) las ven bodega, supervisor general, compras, quien compró y quien ve costos.
        supabase.from('compra_urgente_lineas').select('id, cantidad, unidad, factor, costo_unitario, material:materiales(id, codigo, descripcion, unidad_base)').eq('compra_id', compraId!),
        supabase.from('movimientos').select('id, numero').eq('compra_urgente_id', compraId!).maybeSingle(),
      ]);
      if (compra.error) throw compra.error;
      if (lineas.error) throw lineas.error;
      if (movimiento.error) throw movimiento.error;
      return compra.data ? { compra: compra.data, lineas: lineas.data, movimiento: movimiento.data } : null;
    },
  });

  const [nota, setNota] = useState('');
  const [rechazando, setRechazando] = useState(false);
  const [enviando, setEnviando] = useState<'aceptar' | 'rechazar' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (datos.isPending) return <Cargando />;
  if (datos.isError) return <ErrorDeCarga error={datos.error} reintentar={() => void datos.refetch()} />;
  if (!datos.data) {
    return (
      <div className="mx-auto grid max-w-md gap-4">
        <Vacio titulo="Compra no encontrada">No existe en este proyecto o no tienes acceso.</Vacio>
        <Link to={`${raiz}/compras-urgentes`} className="boton">Ver compras urgentes</Link>
      </div>
    );
  }

  const { compra: c, lineas, movimiento } = datos.data;
  const pendiente = c.estado === 'pendiente';
  // Aprueban (no solo confirman) el supervisor general, el jefe de bodega y el admin.
  const esGerente = proyecto.permisos.esAdmin || proyecto.permisos.rol === 'gerente' || proyecto.permisos.rolAsignado === 'jefe_bodega';
  const propia = c.comprado_por === perfil?.id && !proyecto.permisos.esAdmin;
  const puedeDecidir = pendiente && puedeDecidirCompras(proyecto) && !propia;
  const verbo = esGerente ? 'Aprobar' : 'Confirmar';
  const suma = lineas.reduce((s, l) => s + Number(l.cantidad) * Number(l.costo_unitario), 0);

  async function decidir(aceptar: boolean) {
    if (!aceptar && !nota.trim()) {
      setError('Escribe el motivo del rechazo.');
      return;
    }
    setEnviando(aceptar ? 'aceptar' : 'rechazar');
    setError(null);
    const { error: e } = await supabase.rpc('decidir_compra_urgente', { p_compra: c.id, p_aceptar: aceptar, ...(nota.trim() ? { p_nota: nota.trim() } : {}) });
    setEnviando(null);
    if (e) {
      setError(mensajeDeError(e));
      return;
    }
    setNota('');
    setRechazando(false);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['urgentes', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['movimientos', proyecto.id] }),
    ]);
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <Link to={`${raiz}/compras-urgentes`} className="text-sm text-tenue hover:text-tinta">← Compras urgentes</Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">Compra urgente <span className="font-mono text-xl font-normal text-tenue">{numeroCompra(c.numero)}</span></h1>
          <PillEstadoCompra estado={c.estado} />
        </div>
        <p className="text-sm text-tenue">Compró {c.comprador?.nombre ?? '—'} · registrada {fmtFechaHora(c.registrado_en)}</p>
      </div>

      {recien && c.estado === 'pendiente' && <Aviso tipo="ok">Compra registrada. Queda pendiente: sumará al inventario cuando bodega la confirme o el supervisor general la apruebe.</Aviso>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-4">
          <dl className="tarjeta grid gap-3 p-4 sm:grid-cols-2">
            <Dato etiqueta="Dónde se compró">{c.proveedor?.nombre ?? c.proveedor_texto}</Dato>
            <Dato etiqueta="Fecha de compra">{fmtFecha(c.fecha_compra)}</Dato>
            <Dato etiqueta="Recibo">{DOCUMENTO[c.documento_tipo]}{c.documento_numero ? ` ${c.documento_numero}` : ''}</Dato>
            <Dato etiqueta="Total del recibo"><b className="num">{fmtUsd(Number(c.total_usd))}</b></Dato>
            <div className="sm:col-span-2"><Dato etiqueta="Qué se compró y para qué">{c.motivo}</Dato></div>
          </dl>
          <PartidaDelRegistro tipo="compra_urgente" id={c.id} partidaId={c.partida_id} />

          <section className="grid gap-2">
            <h2 className="font-semibold">Materiales</h2>
            {lineas.length === 0 ? (
              <Aviso>El detalle de materiales y costos lo ven bodega, el supervisor general, Compras y quien hizo la compra.</Aviso>
            ) : (
              <>
                <ul className="tarjeta divide-y divide-linea">
                  {lineas.map((l) => (
                    <li key={l.id} className="grid gap-1 px-3 py-2.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <Link to={`${raiz}/inventario/${l.material?.id}`} className="min-w-0 font-medium hover:underline">{l.material?.descripcion}</Link>
                        <span className="num shrink-0 font-mono">{fmtCantidad(Number(l.cantidad), l.unidad)}</span>
                      </div>
                      <div className="flex flex-wrap justify-between gap-x-3 text-xs text-tenue">
                        <span>
                          <span className="font-mono">{l.material?.codigo}</span>
                          {l.unidad !== l.material?.unidad_base && <> · = {fmtCantidad(Number(l.cantidad) * Number(l.factor), l.material?.unidad_base ?? '')}</>}
                        </span>
                        <span className="num">{fmtCostoUnitario(Number(l.costo_unitario))} por {l.unidad} · {fmtUsd(Number(l.cantidad) * Number(l.costo_unitario))}</span>
                      </div>
                    </li>
                  ))}
                </ul>
                {Math.abs(suma - Number(c.total_usd)) >= 0.01 && (
                  <p className="text-right text-xs text-alerta">La suma de los materiales ({fmtUsd(suma)}) no coincide con el total del recibo.</p>
                )}
              </>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-4">
          <section className="grid gap-2">
            <h2 className="font-semibold">Recibo</h2>
            <FotoComprobante ruta={c.comprobante_ruta} />
          </section>

          <section className="tarjeta grid gap-2 p-4">
            <h2 className="font-semibold">Decisión</h2>
            {!pendiente ? (
              <>
                <p className="text-sm">
                  {c.estado === 'rechazada' ? 'Rechazada' : c.estado === 'aprobada' ? 'Aprobada' : 'Confirmada'} por {c.decisor?.nombre ?? '—'} · {fmtFechaHora(c.decidido_en)}
                </p>
                {c.nota_decision && <p className="text-sm text-tenue">«{c.nota_decision}»</p>}
                {movimiento && (
                  <p className="text-sm">Sumó al inventario en el movimiento <Link className="font-medium underline" to={`${raiz}/movimientos/${movimiento.id}`}>Compra urgente {numeroMovimiento(movimiento.numero)}</Link>.</p>
                )}
                {c.estado === 'rechazada' && <p className="text-xs text-tenue">No sumó nada al inventario.</p>}
              </>
            ) : propia && puedeDecidirCompras(proyecto) ? (
              <Aviso tipo="alerta">No puedes confirmar tu propia compra. Otra persona de bodega o el supervisor general debe decidirla.</Aviso>
            ) : !puedeDecidir ? (
              <p className="text-sm text-tenue">Pendiente: la confirma el bodeguero o el residente cuando recibe el material, o la aprueba el supervisor general o el jefe de bodega.</p>
            ) : (
              <>
                <p className="text-sm text-tenue">
                  {esGerente ? 'Al aprobarla' : 'Confirma solo si recibiste el material. Al confirmarla'} suma al inventario al costo del recibo.
                </p>
                <label className="grid gap-1">
                  <span className="etiqueta">{rechazando ? 'Motivo del rechazo' : 'Nota (opcional)'}</span>
                  <textarea className="campo min-h-16" value={nota} disabled={!!enviando} onChange={(e) => setNota(e.target.value)}
                    placeholder={rechazando ? 'Ej.: el material no llegó a la bodega.' : 'Ej.: recibido completo en bodega.'} />
                </label>
                {!rechazando ? (
                  <div className="flex flex-wrap gap-2">
                    <button className="boton-principal" onClick={() => void decidir(true)} disabled={!!enviando || !enLinea}>
                      {enviando === 'aceptar' ? 'Guardando…' : verbo}
                    </button>
                    <button className="boton border-error text-error" onClick={() => setRechazando(true)} disabled={!!enviando}>Rechazar…</button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button className="boton border-error bg-error text-white hover:bg-error/90" onClick={() => void decidir(false)} disabled={!!enviando || !enLinea}>
                      {enviando === 'rechazar' ? 'Guardando…' : 'Confirmar rechazo'}
                    </button>
                    <button className="boton border-linea" onClick={() => setRechazando(false)} disabled={!!enviando}>Cancelar</button>
                  </div>
                )}
              </>
            )}
          </section>

          {error && <Aviso tipo="error">{error}</Aviso>}
        </aside>
      </div>
    </div>
  );
}
