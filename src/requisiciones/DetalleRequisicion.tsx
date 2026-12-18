import { useState, type ReactNode } from 'react';
import { PartidaDelRegistro } from '../presupuesto/Partidas';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { redondear4 } from '../lib/catalogo';
import { fmtCantidad, fmtCostoUnitario, fmtFecha, fmtFechaHora, fmtUsd, hoySV, nombreTipoMovimiento } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useEnLinea } from '../lib/useEnLinea';
import { useSesion } from '../auth/sesion';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Llave, Pill, Vacio } from '../ui/Estados';
import { numeroMovimiento } from '../movimientos/Movimientos';
import { revertidos } from '../movimientos/usePorRevisar';
import { leerNumero } from '../registrar/LineasMaterial';
import { SelectorProveedor } from '../registrar/SelectorProveedor';
import { Cotizaciones } from './Cotizaciones';
import { useCotizaciones, type Cotizacion } from './useCotizaciones';
import {
  PillEstadoRequisicion, numeroRequisicion, puedeComprarRequisicion, puedeCrearRequisicion, puedeDecidirRequisicion,
} from './comun';

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-tenue">{etiqueta}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** Paso del seguimiento: hecho (con fecha y persona) o todavía no. */
function Paso({ hecho, titulo, detalle, error }: { hecho: boolean; titulo: string; detalle?: ReactNode; error?: boolean }) {
  return (
    <li className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2">
      <span className={`mt-0.5 grid h-4 w-4 place-items-center rounded-full border-2 ${error ? 'border-error bg-error' : hecho ? 'border-ok bg-ok' : 'border-linea bg-superficie'}`} aria-hidden="true" />
      <span className="grid">
        <span className={`text-sm ${hecho || error ? 'font-medium' : 'text-tenue'}`}>{titulo}</span>
        {detalle && <span className="text-xs text-tenue">{detalle}</span>}
      </span>
    </li>
  );
}

type LineaCompra = { cantidad: string; precio: string };

export function DetalleRequisicion() {
  const { requisicionId } = useParams();
  const proyecto = useProyecto();
  const { perfil } = useSesion();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const enLinea = useEnLinea();
  const recien = (useLocation().state as { recien?: 'enviada' | 'guardada' } | null)?.recien;
  const raiz = `/p/${proyecto.id}`;

  const clave = ['requisiciones', proyecto.id, 'detalle', requisicionId];
  useCambiosEnVivo(proyecto.id, ['requisiciones', 'movimientos'], [clave]);

  const datos = useQuery({
    queryKey: clave,
    queryFn: async () => {
      const [req, entradas] = await Promise.all([
        supabase
          .from('requisiciones')
          .select(`*,
            autor:perfiles!requisiciones_creado_por_fkey(nombre),
            decisor:perfiles!requisiciones_decidido_por_fkey(nombre),
            comprador:perfiles!requisiciones_comprada_por_fkey(nombre),
            proveedor:proveedores(nombre),
            quitadas:requisicion_lineas_quitadas(id, cantidad, unidad, motivo, quitada_en,
              material:materiales(codigo, descripcion),
              quitador:perfiles!requisicion_lineas_quitadas_quitada_por_fkey(nombre)),
            lineas:requisicion_lineas(id, cantidad, unidad, factor, cantidad_base, cantidad_comprada_base, notas, cantidad_solicitada, motivo_ajuste,
              material:materiales(id, codigo, descripcion, unidad_base),
              frente:frentes(nombre),
              precio:requisicion_precios(precio_unitario_base),
              recibido:movimiento_lineas(delta_base))`)
          .eq('id', requisicionId!)
          .eq('proyecto_id', proyecto.id)
          .maybeSingle(),
        supabase
          .from('movimientos')
          .select('id, numero, tipo, fecha, requiere_revision, movimiento_revertido_id, registrador:perfiles!movimientos_registrado_por_fkey(nombre)')
          .eq('requisicion_id', requisicionId!)
          .order('fecha'),
      ]);
      if (req.error) throw req.error;
      if (entradas.error) throw entradas.error;
      const anuladas = await revertidos(entradas.data.map((m) => m.id));
      return req.data ? { req: req.data, entradas: entradas.data.map((m) => ({ ...m, revertida: anuladas.has(m.id) })) } : null;
    },
  });

  const [motivo, setMotivo] = useState('');
  const [rechazando, setRechazando] = useState(false);
  // Aprobación con cambios: cantidad aprobada por línea (texto del campo).
  const [ajustando, setAjustando] = useState(false);
  const [aprobado, setAprobado] = useState<Record<string, string>>({});
  const [borrando, setBorrando] = useState(false);
  const [comprando, setComprando] = useState(false);
  const [numeroOc, setNumeroOc] = useState('');
  const [cotizacionCompra, setCotizacionCompra] = useState<Cotizacion>();
  const [proveedorId, setProveedorId] = useState('');
  const [compra, setCompra] = useState<Record<string, LineaCompra>>({});
  const [enviando, setEnviando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);

  const { consulta: cotizaciones, visible: verCotizaciones } = useCotizaciones(proyecto, requisicionId, datos.data?.req.estado);

  if (datos.isPending) return <Cargando />;
  if (datos.isError) return <ErrorDeCarga error={datos.error} reintentar={() => void datos.refetch()} />;
  if (!datos.data) {
    return (
      <div className="mx-auto grid max-w-md gap-4">
        <Vacio titulo="Requisición no encontrada">No existe en este proyecto o no tienes acceso.</Vacio>
        <Link to={`${raiz}/requisiciones`} className="boton">Ver requisiciones</Link>
      </div>
    );
  }

  const { req: r, entradas } = datos.data;
  const esAutor = r.creado_por === perfil?.id;
  const lineas = r.lineas.map((l) => {
    const factor = Number(l.factor);
    const pedidoBase = Number(l.cantidad_base);
    const compradoBase = l.cantidad_comprada_base == null ? null : Number(l.cantidad_comprada_base);
    const recibidoBase = redondear4(l.recibido.reduce((s, m) => s + Number(m.delta_base), 0));
    const objetivo = compradoBase ?? pedidoBase;
    const precioBase = l.precio ? Number(l.precio.precio_unitario_base) : null;
    const cantidad = Number(l.cantidad);
    return {
      ...l,
      cantidad,
      factor,
      comprado: compradoBase == null ? null : redondear4(compradoBase / factor),
      recibido: redondear4(recibidoBase / factor),
      pendiente: redondear4((objetivo - recibidoBase) / factor),
      precio: precioBase == null ? null : precioBase * factor,
      subtotal: precioBase == null ? null : precioBase * objetivo,
    };
  });
  const verPrecios = lineas.some((l) => l.precio != null);
  const totalOc = verPrecios ? lineas.reduce((s, l) => s + (l.subtotal ?? 0), 0) : null;
  const seCompro = r.estado === 'comprada' || r.estado === 'recibida';
  const elegida = cotizaciones.data?.find((o) => o.elegida);
  const eleccionCambio = comprando && cotizaciones.isSuccess && (
    cotizacionCompra?.cotizacion_id !== elegida?.cotizacion_id
    || cotizacionCompra?.datos.proveedor_id !== elegida?.datos.proveedor_id
  );
  const atrasada = !!r.necesaria_para && r.necesaria_para < hoySV() && ['borrador', 'enviada', 'aprobada', 'comprada'].includes(r.estado);

  async function terminar(mensajeOk?: () => void) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['requisiciones', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['frentes', proyecto.id, 'estado'] }),
      queryClient.invalidateQueries({ queryKey: ['presupuesto', proyecto.id, 'frentes'] }),
    ]);
    mensajeOk?.();
  }

  async function ejecutar(accion: string, fn: () => PromiseLike<{ error: unknown }>, despues?: () => void) {
    if (!enLinea) {
      setError('Sin conexión: no se pudo guardar. Revisa tu internet e inténtalo de nuevo.');
      return;
    }
    setEnviando(accion);
    setError(null);
    const { error: e } = await fn();
    setEnviando(null);
    if (e) {
      setError(mensajeDeError(e));
      return;
    }
    await terminar(despues);
  }

  function decidir(aprobar: boolean) {
    if (!aprobar && !motivo.trim()) {
      setError('Escribe el motivo del rechazo.');
      return;
    }
    void ejecutar(aprobar ? 'aprobar' : 'rechazar',
      () => supabase.rpc('decidir_requisicion', { p_requisicion: r.id, p_aprobar: aprobar, ...(aprobar ? {} : { p_motivo: motivo.trim() }) }),
      () => { setMotivo(''); setRechazando(false); });
  }

  function abrirAjuste() {
    setAjustando(true);
    setRechazando(false);
    setError(null);
    setAprobado(Object.fromEntries(lineas.map((l) => [l.id, String(l.cantidad)])));
    requestAnimationFrame(() => document.getElementById('orden-compra')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  // Solo se mandan las líneas que cambian.
  const cambiosAprobacion = lineas.flatMap((l) => {
    const n = leerNumero(aprobado[l.id] ?? '');
    return n != null && n !== l.cantidad ? [{ linea_id: l.id, cantidad: n }] : [];
  });
  const errorAjuste = !ajustando ? null
    : lineas.some((l) => { const n = leerNumero(aprobado[l.id] ?? ''); return n == null || n < 0; }) ? 'Escribe cantidades de 0 en adelante.'
    : lineas.some((l) => (leerNumero(aprobado[l.id] ?? '') ?? 0) > l.cantidad) ? 'Solo puedes aprobar lo pedido o menos. Si hace falta más, se pide en una requisición nueva.'
    : lineas.every((l) => leerNumero(aprobado[l.id] ?? '') === 0) ? 'No queda ningún material. Si no apruebas nada, rechaza la requisición.'
    : cambiosAprobacion.length === 0 ? 'No cambiaste ninguna cantidad. Usa «Aprobar» si todo está bien.'
    : !motivo.trim() ? 'Explica por qué apruebas menos de lo pedido.'
    : null;

  function aprobarConCambios() {
    setIntento(true);
    if (errorAjuste) return;
    void ejecutar('aprobar', () => supabase.rpc('decidir_requisicion', {
      p_requisicion: r.id, p_aprobar: true, p_motivo: motivo.trim(), p_ajustes: cambiosAprobacion,
    }), () => { setMotivo(''); setAjustando(false); setIntento(false); });
  }

  function borrar() {
    void ejecutar('borrar', async () => {
      const { data, error: e } = await supabase.from('requisiciones').delete().eq('id', r.id).select('id');
      if (!e && data.length === 0) return { error: new Error('No se pudo borrar: solo su autor borra una requisición en borrador.') };
      return { error: e };
    }, () => navigate(`${raiz}/requisiciones`, { replace: true }));
  }

  function abrirCompra() {
    setComprando(true);
    setIntento(false);
    setCotizacionCompra(elegida);
    if (elegida) setProveedorId(elegida.datos.proveedor_id);
    else if (cotizacionCompra) setProveedorId('');
    setCompra(Object.fromEntries(lineas.map((l) => {
      const precio = elegida?.precios[l.id];
      return [l.id, { cantidad: String(l.cantidad), precio: precio == null ? '' : String(precio) }];
    })));
    // En celular el formulario queda arriba del botón: se lleva la vista hasta él.
    requestAnimationFrame(() => document.getElementById('orden-compra')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  const faltaCompra: string[] = [];
  if (!numeroOc.trim()) faltaCompra.push('el número de OC');
  if (!proveedorId) faltaCompra.push('el proveedor');
  if (Object.values(compra).some((c) => (leerNumero(c.cantidad) ?? -1) < 0)) faltaCompra.push('cantidades válidas (0 o más)');
  if (Object.values(compra).some((c) => c.precio.trim() !== '' && (leerNumero(c.precio) ?? -1) < 0)) faltaCompra.push('precios válidos');
  if (Object.values(compra).length > 0 && Object.values(compra).every((c) => leerNumero(c.cantidad) === 0)) faltaCompra.push('al menos un material con cantidad');
  const totalCompra = lineas.reduce((s, l) => {
    const c = compra[l.id];
    const n = c ? leerNumero(c.cantidad) : null;
    const p = c?.precio.trim() ? leerNumero(c.precio) : cotizacionCompra?.precios[l.id];
    return n != null && p != null ? s + n * p : s;
  }, 0);

  function guardarCompra() {
    setIntento(true);
    if (faltaCompra.length > 0 || eleccionCambio) return;
    void ejecutar('comprar', () => supabase.rpc('marcar_requisicion_comprada', {
      p_requisicion: r.id,
      p_numero_oc: numeroOc.trim(),
      p_proveedor: proveedorId,
      p_lineas: lineas.map((l) => {
        const c = compra[l.id]!;
        const precio = leerNumero(c.precio);
        return { linea_id: l.id, cantidad_comprada: leerNumero(c.cantidad), ...(precio != null ? { precio_unitario: precio } : {}) };
      }),
    }), () => setComprando(false));
  }

  // ---------------------------------------------------------------- acciones
  let acciones: ReactNode;
  if (proyecto.estado !== 'activo') {
    acciones = <p className="text-sm text-tenue">El proyecto está archivado: solo se puede consultar.</p>;
  } else if (r.estado === 'borrador') {
    acciones = esAutor ? (
      <>
        <p className="text-sm text-tenue">Todavía no le llega a Compras. Envíala cuando esté lista: después ya no se edita.</p>
        <button className="boton-principal" disabled={!!enviando || !enLinea || lineas.length === 0}
          onClick={() => void ejecutar('enviar', () => supabase.rpc('enviar_requisicion', { p_requisicion: r.id }))}>
          {enviando === 'enviar' ? 'Enviando…' : 'Enviar a Compras'}
        </button>
        {lineas.length === 0 && <p className="text-xs text-tenue">Agrega al menos un material para enviarla.</p>}
        <Link to="editar" className="boton">Editar</Link>
        {!borrando ? (
          <button className="justify-self-start text-sm text-error hover:underline" disabled={!!enviando} onClick={() => setBorrando(true)}>Borrar borrador…</button>
        ) : (
          <div className="grid gap-2 rounded-md border border-error/40 p-3">
            <p className="text-sm">¿Borrar este borrador? No se puede deshacer.</p>
            <div className="flex flex-wrap gap-2">
              <button className="boton border-error bg-error text-white hover:bg-error/90" disabled={!!enviando || !enLinea} onClick={borrar}>
                {enviando === 'borrar' ? 'Borrando…' : 'Sí, borrar'}
              </button>
              <button className="boton" disabled={!!enviando} onClick={() => setBorrando(false)}>Cancelar</button>
            </div>
          </div>
        )}
      </>
    ) : <p className="text-sm text-tenue">Borrador de {r.autor?.nombre}. Todavía no se ha enviado.</p>;
  } else if (r.estado === 'enviada') {
    acciones = puedeDecidirRequisicion(proyecto) ? (ajustando ? (
      <>
        <p className="text-sm text-tenue">Baja las cantidades o quita materiales en la lista. Lo que no cambies se aprueba como se pidió.</p>
        <label className="grid gap-1">
          <span className="etiqueta">Motivo de los cambios</span>
          <textarea className="campo min-h-16" value={motivo} disabled={!!enviando} onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej.: hay existencia en bodega para una parte." />
        </label>
        {intento && errorAjuste && <Aviso tipo="error">{errorAjuste}</Aviso>}
        <div className="flex flex-wrap gap-2">
          <button className="boton-principal" disabled={!!enviando || !enLinea} onClick={aprobarConCambios}>
            {enviando === 'aprobar' ? 'Guardando…' : 'Aprobar con estos cambios'}
          </button>
          <button className="boton" disabled={!!enviando} onClick={() => { setAjustando(false); setIntento(false); setError(null); }}>Cancelar</button>
        </div>
      </>
    ) : (
      <>
        <p className="text-sm text-tenue">Revisa lo que se pide. Si la apruebas, después registras la orden de compra.</p>
        {rechazando && (
          <label className="grid gap-1">
            <span className="etiqueta">Motivo del rechazo</span>
            <textarea className="campo min-h-16" value={motivo} disabled={!!enviando} onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej.: hay existencia suficiente en el proyecto." />
          </label>
        )}
        {!rechazando ? (
          <div className="flex flex-wrap gap-2">
            <button className="boton-principal" disabled={!!enviando || !enLinea} onClick={() => decidir(true)}>{enviando === 'aprobar' ? 'Guardando…' : 'Aprobar'}</button>
            <button className="boton" disabled={!!enviando} onClick={abrirAjuste}>Aprobar con cambios…</button>
            <button className="boton border-error text-error" disabled={!!enviando} onClick={() => setRechazando(true)}>Rechazar…</button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button className="boton border-error bg-error text-white hover:bg-error/90" disabled={!!enviando || !enLinea} onClick={() => decidir(false)}>
              {enviando === 'rechazar' ? 'Guardando…' : 'Confirmar rechazo'}
            </button>
            <button className="boton" disabled={!!enviando} onClick={() => setRechazando(false)}>Cancelar</button>
          </div>
        )}
      </>
    )) : <p className="text-sm text-tenue">Esperando que Compras la apruebe o la rechace.</p>;
  } else if (r.estado === 'aprobada') {
    acciones = puedeComprarRequisicion(proyecto) ? (
      comprando
        ? <p className="text-sm text-tenue">Completa la orden de compra en la sección de materiales.</p>
        : (
          <>
            <p className="text-sm text-tenue">Cuando hagas el pedido al proveedor, registra la orden de compra: número, proveedor, cantidades y precios.</p>
            <button className="boton-principal" disabled={!cotizaciones.isSuccess} onClick={abrirCompra}>Registrar orden de compra</button>
            {cotizaciones.isError && <p className="text-xs text-error">Vuelve a cargar el comparativo para registrar la OC.</p>}
          </>
        )
    ) : <p className="text-sm text-tenue">Aprobada. Compras registrará la orden de compra.</p>;
  } else if (r.estado === 'comprada') {
    acciones = proyecto.permisos.bodega ? (
      <>
        <p className="text-sm text-tenue">Cuando llegue el material, regístralo con una entrada ligada a esta orden de compra.</p>
        <Link to={`${raiz}/registrar/entrada?requisicion=${r.id}`} className="boton-principal">Registrar entrada de la OC</Link>
      </>
    ) : <p className="text-sm text-tenue">Comprada. Falta que bodega reciba el material.</p>;
  } else if (r.estado === 'recibida') {
    acciones = <p className="text-sm">Recibida completa el {fmtFecha(r.recibida_en)}.</p>;
  } else {
    acciones = (
      <>
        <p className="text-sm">Rechazada: no se reabre.</p>
        {puedeCrearRequisicion(proyecto) && esAutor && (
          <Link to={`${raiz}/requisiciones/nueva`} state={{ copia: r.id }} className="boton">Crear una nueva a partir de esta</Link>
        )}
      </>
    );
  }

  return (
    <div className="grid min-w-0 gap-5">
      <div className="grid gap-1">
        <Link to={`${raiz}/requisiciones`} className="text-sm text-tenue hover:text-tinta">← Requisiciones</Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">{r.titulo}</h1>
          <PillEstadoRequisicion estado={r.estado} />
        </div>
        <p className="text-sm text-tenue"><span className="font-mono">{numeroRequisicion(r.numero)}</span> · pedida por {r.autor?.nombre ?? '—'}</p>
      </div>

      {recien === 'enviada' && r.estado === 'enviada' && <Aviso tipo="ok">Requisición enviada. Compras la revisará; aquí verás si la aprueba o la rechaza.</Aviso>}
      {recien === 'guardada' && r.estado === 'borrador' && <Aviso tipo="ok">Borrador guardado. Todavía no se envía a Compras.</Aviso>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-4">
          <dl className="tarjeta grid gap-3 p-4 sm:grid-cols-2">
            <Dato etiqueta="Se necesita para">
              {r.necesaria_para ? <span className={atrasada ? 'font-semibold text-error' : ''}>{fmtFecha(r.necesaria_para)}{atrasada && ' · vencida'}</span> : 'Sin fecha'}
            </Dato>
            <Dato etiqueta="Orden de compra">{r.numero_oc ? <>{r.numero_oc} · {r.proveedor?.nombre}</> : '—'}</Dato>
            {r.notas && <div className="sm:col-span-2"><Dato etiqueta="Notas para Compras">{r.notas}</Dato></div>}
            {r.estado === 'rechazada' && <div className="sm:col-span-2"><Dato etiqueta="Motivo del rechazo"><span className="text-error">{r.motivo_rechazo}</span></Dato></div>}
          </dl>
          {!comprando && <PartidaDelRegistro tipo="requisicion" id={r.id} partidaId={r.partida_id} />}

          <section id="orden-compra" className="grid scroll-mt-20 gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-semibold">{comprando ? 'Orden de compra' : ajustando && r.estado === 'enviada' ? 'Qué se aprueba' : 'Materiales'}</h2>
              <span className="text-sm text-tenue">{lineas.length} {lineas.length === 1 ? 'material' : 'materiales'}</span>
            </div>

            {comprando ? (
              <div className="grid gap-3">
                <div className="tarjeta grid gap-3 p-4 sm:grid-cols-2">
                  <label className="grid gap-1">
                    <span className="etiqueta">Número de orden de compra</span>
                    <input className={`campo font-mono ${intento && !numeroOc.trim() ? 'border-error' : ''}`} value={numeroOc} disabled={!!enviando}
                      onChange={(e) => setNumeroOc(e.target.value)} placeholder="Ej.: OC-2026-0150" />
                  </label>
                  <SelectorProveedor valor={proveedorId} cambiar={setProveedorId} deshabilitado={!!enviando}
                    bloqueado={!!cotizacionCompra} nombreActual={cotizacionCompra?.proveedor}
                    mensajeBloqueado="Viene de la cotización elegida." />
                </div>
                {cotizacionCompra && <Aviso>Precios de la cotización elegida de {cotizacionCompra.proveedor}</Aviso>}
                {eleccionCambio && <Aviso tipo="alerta">Cambió la cotización elegida. Cancela y abre de nuevo la orden de compra.</Aviso>}
                <ul className="grid gap-2">
                  {lineas.map((l) => {
                    const c = compra[l.id] ?? { cantidad: '', precio: '' };
                    const cambiar = (cambio: Partial<LineaCompra>) => setCompra((x) => ({ ...x, [l.id]: { ...c, ...cambio } }));
                    const n = leerNumero(c.cantidad);
                    const distinta = n != null && n !== Number(l.cantidad);
                    return (
                      <li key={l.id} className="tarjeta grid gap-2 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold leading-tight">{l.material?.descripcion}</p>
                            <p className="text-xs text-tenue"><span className="font-mono">{l.material?.codigo}</span> · se pidieron {fmtCantidad(Number(l.cantidad), l.unidad)}</p>
                            {l.frente && <p className="text-xs text-tenue">Frente: {l.frente.nombre}</p>}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[10rem_12rem]">
                          <label className="grid gap-1">
                            <span className="text-xs text-tenue">Cantidad comprada ({l.unidad})</span>
                            <input className={`campo num font-mono ${intento && (n ?? -1) < 0 ? 'border-error' : ''}`} inputMode="decimal" value={c.cantidad}
                              disabled={!!enviando} onChange={(e) => cambiar({ cantidad: e.target.value })} />
                          </label>
                          <label className="grid gap-1">
                            <span className="text-xs text-tenue">Precio por {l.unidad} (opcional)</span>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tenue">$</span>
                              <input className="campo num pl-6 font-mono" inputMode="decimal" value={c.precio} disabled={!!enviando}
                                onChange={(e) => cambiar({ precio: e.target.value })} placeholder="0.00" />
                            </div>
                          </label>
                        </div>
                        {distinta && <p className="text-xs text-alerta">{n === 0 ? 'No se compra: no quedará pendiente de recibir.' : 'Distinto de lo pedido: bodega recibirá contra lo comprado.'}</p>}
                      </li>
                    );
                  })}
                </ul>
                <p className="text-xs text-tenue"><Llave /> El precio negociado queda como costo real de la entrada. Solo lo ve quien tiene «ver costos». {cotizacionCompra ? 'Si dejas un precio vacío, se usa el de la cotización cuando exista.' : 'Si lo dejas vacío, la entrada usará un costo estimado.'}</p>
                <div className="tarjeta grid gap-2 p-4">
                  <PartidaDelRegistro tipo="requisicion" id={r.id} partidaId={r.partida_id} montoNuevo={totalCompra > 0 ? totalCompra : undefined} />
                  {totalCompra > 0 && <p className="flex justify-between text-sm"><span>Total con precio</span><b className="num">{fmtUsd(totalCompra)}</b></p>}
                  {intento && faltaCompra.length > 0 && <Aviso tipo="error">Falta: {faltaCompra.join(', ')}.</Aviso>}
                  {error && <Aviso tipo="error">{error}</Aviso>}
                  <div className="flex flex-wrap gap-2">
                    <button className="boton-principal" disabled={!!enviando || !enLinea || eleccionCambio} onClick={guardarCompra}>{enviando === 'comprar' ? 'Guardando…' : 'Guardar orden de compra'}</button>
                    <button className="boton" disabled={!!enviando} onClick={() => { setComprando(false); setError(null); }}>Cancelar</button>
                  </div>
                </div>
              </div>
            ) : ajustando && r.estado === 'enviada' ? (
              <ul className="grid gap-2">
                {lineas.map((l) => {
                  const texto = aprobado[l.id] ?? '';
                  const n = leerNumero(texto);
                  const malo = n == null || n < 0 || n > l.cantidad;
                  return (
                    <li key={l.id} className="tarjeta grid gap-2 p-3">
                      <div className="min-w-0">
                        <p className="font-semibold leading-tight">{l.material?.descripcion}</p>
                        <p className="text-xs text-tenue"><span className="font-mono">{l.material?.codigo}</span> · se pidieron {fmtCantidad(l.cantidad, l.unidad)}</p>
                        {l.frente && <p className="text-xs text-tenue">Frente: {l.frente.nombre}</p>}
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="grid gap-1">
                          <span className="text-xs text-tenue">Se aprueba ({l.unidad})</span>
                          <input className={`campo num w-36 font-mono ${intento && malo ? 'border-error' : ''}`} inputMode="decimal" value={texto}
                            disabled={!!enviando} onChange={(e) => setAprobado((x) => ({ ...x, [l.id]: e.target.value }))} />
                        </label>
                        {n !== 0
                          ? <button type="button" className="boton" disabled={!!enviando} onClick={() => setAprobado((x) => ({ ...x, [l.id]: '0' }))}>Quitar</button>
                          : <button type="button" className="boton" disabled={!!enviando} onClick={() => setAprobado((x) => ({ ...x, [l.id]: String(l.cantidad) }))}>Volver a incluir</button>}
                      </div>
                      {n === 0 && <p className="text-xs text-alerta">Se quita de la requisición.</p>}
                      {n != null && n > 0 && n < l.cantidad && <p className="text-xs text-alerta">Se aprueba menos de lo pedido.</p>}
                      {n != null && n > l.cantidad && <p className="text-xs text-error">No puede ser más de lo pedido.</p>}
                    </li>
                  );
                })}
              </ul>
            ) : lineas.length === 0 ? (
              <Vacio titulo="Sin materiales">Edita el borrador para agregar lo que se necesita.</Vacio>
            ) : (
              <>
                <ul className="tarjeta divide-y divide-linea">
                  {lineas.map((l) => (
                    <li key={l.id} className="grid gap-1 px-3 py-2.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <Link to={`${raiz}/inventario/${l.material?.id}`} className="min-w-0 font-medium hover:underline">{l.material?.descripcion}</Link>
                        <span className="num shrink-0 font-mono">{fmtCantidad(Number(l.cantidad), l.unidad)}</span>
                      </div>
                      <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs text-tenue">
                        <span>
                          <span className="font-mono">{l.material?.codigo}</span>
                          {l.unidad !== l.material?.unidad_base && <> · = {fmtCantidad(Number(l.cantidad_base), l.material?.unidad_base ?? '')}</>}
                          {l.frente && <> · Frente: {l.frente.nombre}</>}
                        </span>
                        {seCompro && (
                          <span className="num">
                            {l.comprado != null && l.comprado !== Number(l.cantidad) && <>comprado <b className="text-tinta">{fmtCantidad(l.comprado, l.unidad)}</b> · </>}
                            recibido <b className="text-tinta">{fmtCantidad(l.recibido, l.unidad)}</b>
                            {l.pendiente > 0 && <> · <span className="font-semibold text-alerta">falta {fmtCantidad(l.pendiente, l.unidad)}</span></>}
                            {l.pendiente < 0 && <> · <span className="font-semibold text-alerta">{fmtCantidad(-l.pendiente, l.unidad)} de más</span></>}
                          </span>
                        )}
                      </div>
                      {l.cantidad_solicitada != null && (
                        <p className="text-xs text-alerta">
                          Se pidieron {fmtCantidad(Number(l.cantidad_solicitada), l.unidad)}; Compras aprobó {fmtCantidad(l.cantidad, l.unidad)}.
                          {l.motivo_ajuste && <span className="text-tenue"> Motivo: {l.motivo_ajuste}</span>}
                        </p>
                      )}
                      {l.precio != null && (
                        <p className="num text-right text-xs text-tenue"><Llave /> {fmtCostoUnitario(l.precio)} por {l.unidad} · {fmtUsd(l.subtotal)}</p>
                      )}
                    </li>
                  ))}
                </ul>
                {totalOc != null && <p className="num text-right text-sm"><Llave /> Total de la OC <b>{fmtUsd(totalOc)}</b></p>}
              </>
            )}
            {!comprando && !ajustando && r.quitadas.length > 0 && (
              <div className="grid gap-1.5 pt-2">
                <h3 className="text-sm font-semibold">Quitados al aprobar</h3>
                <ul className="tarjeta divide-y divide-linea">
                  {r.quitadas.map((q) => (
                    <li key={q.id} className="grid gap-0.5 px-3 py-2 text-sm">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 text-tenue line-through">{q.material?.descripcion}</span>
                        <span className="num shrink-0 font-mono text-tenue">{fmtCantidad(Number(q.cantidad), q.unidad)}</span>
                      </div>
                      <span className="text-xs text-tenue"><span className="font-mono">{q.material?.codigo}</span> · {q.quitador?.nombre} · {q.motivo}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        <aside className="grid content-start gap-4">
          <section className="tarjeta grid gap-2 p-4">
            <h2 className="font-semibold">Qué sigue</h2>
            {acciones}
            {!comprando && error && <Aviso tipo="error">{error}</Aviso>}
          </section>

          <section className="tarjeta grid gap-3 p-4">
            <h2 className="font-semibold">Seguimiento</h2>
            <ol className="grid gap-2.5">
              <Paso hecho titulo="Creada" detalle={<>{r.autor?.nombre} · {fmtFechaHora(r.creado_en)}</>} />
              <Paso hecho={!!r.enviada_en} titulo="Enviada a Compras" detalle={r.enviada_en ? fmtFechaHora(r.enviada_en) : undefined} />
              {r.estado === 'rechazada' ? (
                <Paso hecho={false} error titulo="Rechazada" detalle={<>{r.decisor?.nombre} · {fmtFechaHora(r.decidido_en)}</>} />
              ) : (
                <Paso hecho={!!r.decidido_en} titulo="Aprobada por Compras" detalle={r.decidido_en ? <>{r.decisor?.nombre} · {fmtFechaHora(r.decidido_en)}</> : undefined} />
              )}
              {r.estado !== 'rechazada' && (
                <>
                  <Paso hecho={!!r.comprada_en} titulo="Orden de compra" detalle={r.comprada_en ? <>{r.numero_oc} · {r.comprador?.nombre} · {fmtFechaHora(r.comprada_en)}</> : undefined} />
                  <Paso hecho={r.estado === 'recibida'} titulo="Recibida en bodega" detalle={r.estado === 'recibida' ? fmtFechaHora(r.recibida_en) : r.estado === 'comprada' && entradas.length > 0 ? 'Recibida en parte' : undefined} />
                </>
              )}
            </ol>
          </section>

          {entradas.length > 0 && (
            <section className="grid gap-2">
              <h2 className="font-semibold">Entradas de esta OC</h2>
              <ul className="tarjeta divide-y divide-linea">
                {entradas.map((m) => (
                  <li key={m.id}>
                    <Link to={`${raiz}/movimientos/${m.id}`} className="flex items-center justify-between gap-2 px-3 py-2 text-sm hover:bg-suave">
                      <span>
                        <span className="font-medium">{nombreTipoMovimiento(m.tipo)} {numeroMovimiento(m.numero)}</span>
                        <span className="block text-xs text-tenue">{fmtFechaHora(m.fecha)} · {m.registrador?.nombre}</span>
                      </span>
                      {m.revertida ? <Pill>Revertida</Pill> : m.requiere_revision && !m.movimiento_revertido_id ? <Pill tipo="alerta">Con diferencias</Pill> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
      {verCotizaciones && (
        <Cotizaciones key={r.id} proyecto={proyecto} requisicionId={r.id} numero={r.numero} lineas={lineas}
          consulta={cotizaciones} editable={r.estado === 'aprobada' && puedeComprarRequisicion(proyecto)} enLinea={enLinea} />
      )}
    </div>
  );
}
