import { useState, type ReactNode } from 'react';
import { PartidaDelRegistro } from '../presupuesto/Partidas';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { urlComprobante } from '../lib/fotos';
import { mensajeDeError } from '../lib/errores';
import { fmtCantidad, fmtCostoUnitario, fmtFechaHora, fmtUsd, nombreTipoMovimiento } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useEnLinea } from '../lib/useEnLinea';
import { CABECERA_CLAVE_ENVIO, useClaveEnvio } from '../lib/claveEnvio';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Llave, Pill, Vacio } from '../ui/Estados';
import { PillEstadoTraslado, numeroTraslado } from '../traslados/api';
import { numeroConteo } from '../conteo/api';
import { VisorFoto } from '../ui/VisorFoto';
import { numeroRequisicion } from '../requisiciones/comun';
import { numeroMovimiento, uno } from './Movimientos';
import { puedeValorizar } from '../inicio/costos';
import { leerNumero } from '../registrar/LineasMaterial';
import { abrirFotoComprobante, esEscritorio } from '../escritorio/escritorio';
import { puedeRevisarEntrada } from '../recepcion/api';
import { nombreDiferencia } from '../recepcion/diferencias';

const OTRO: Record<string, string> = { entrada: 'otra', salida: 'otra', devolucion: 'otra', traslado: 'otro', ajuste: 'otro' };
const DOCUMENTO: Record<string, string> = { ccf: 'CCF', factura: 'Factura', remision: 'Remisión', ticket: 'Ticket', otro: 'Documento' };

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-tenue">{etiqueta}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export function FotoComprobante({ ruta }: { ruta: string }) {
  const url = useQuery({ queryKey: ['foto', ruta], staleTime: 50 * 60_000, queryFn: () => urlComprobante(ruta) });
  const [abierta, setAbierta] = useState(false);
  if (url.isPending) return <div className="grid min-h-40 place-items-center rounded-md bg-suave text-sm text-tenue">Cargando foto…</div>;
  if (url.isError) return <Aviso tipo="error">{mensajeDeError(url.error)}</Aviso>;
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)} title="Ver la foto en grande"
        className="relative block w-full overflow-hidden rounded-md border border-linea bg-suave">
        <img src={url.data} alt="Foto del comprobante" className="max-h-96 w-full object-contain" />
        <span className="absolute bottom-2 right-2 rounded-full bg-tinta/80 px-2.5 py-1 text-xs font-medium text-white">Ver en grande</span>
      </button>
      {abierta && (
        <VisorFoto url={url.data} alt="Foto del comprobante" cerrar={() => setAbierta(false)}
          // En el escritorio no se abren ventanas nuevas: la foto se abre en el navegador.
          abrirOriginal={() => { if (esEscritorio()) void abrirFotoComprobante(url.data); else window.open(url.data, '_blank', 'noopener'); }} />
      )}
    </>
  );
}

/** Compras registra el costo real de una línea que entró con costo estimado. */
function CostoReal({ lineaId, unidad, alGuardar }: { lineaId: string; unidad: string; alGuardar: () => Promise<void> }) {
  const enLinea = useEnLinea();
  const [abierto, setAbierto] = useState(false);
  const [costo, setCosto] = useState('');
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    const n = leerNumero(costo);
    if (n == null || n < 0) {
      setError(`Escribe el costo real por ${unidad} (0 o más).`);
      return;
    }
    setGuardando(true);
    setError(null);
    const { error: e } = await supabase.rpc('valorizar_linea', { p_linea: lineaId, p_costo_unitario: n, ...(nota.trim() ? { p_nota: nota.trim() } : {}) });
    setGuardando(false);
    if (e) {
      setError(mensajeDeError(e));
      return;
    }
    await alGuardar();
  }

  if (!abierto) {
    return <button type="button" className="justify-self-end text-xs font-semibold text-tinta underline" onClick={() => setAbierto(true)}>Registrar costo real</button>;
  }
  return (
    <div className="grid gap-2 rounded-md border border-linea bg-suave p-2">
      <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:items-end">
        <label className="grid gap-1">
          <span className="text-xs text-tenue">Costo real por {unidad}</span>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tenue">$</span>
            <input className="campo num pl-6 font-mono" inputMode="decimal" value={costo} disabled={guardando} onChange={(e) => setCosto(e.target.value)} placeholder="0.00" />
          </div>
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-tenue">Nota (opcional)</span>
          <input className="campo" value={nota} disabled={guardando} onChange={(e) => setNota(e.target.value)} placeholder="Ej.: según CCF 1234 del proveedor" />
        </label>
        <div className="flex gap-2">
          <button type="button" className="boton-principal" disabled={guardando || !enLinea} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          <button type="button" className="boton" disabled={guardando} onClick={() => { setAbierto(false); setError(null); }}>Cancelar</button>
        </div>
      </div>
      <p className="text-xs text-tenue">Si el material aún está en bodega, se corrige su valor; si ya se consumió, la diferencia se suma al consumo del proyecto. No se puede cambiar después.</p>
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  );
}

export function DetalleMovimiento() {
  const { movimientoId } = useParams();
  const proyecto = useProyecto();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const enLinea = useEnLinea();
  const envio = useClaveEnvio();
  const recien = (useLocation().state as { recien?: boolean } | null)?.recien;

  // Rutas absolutas: «..» en React Router sube por rutas, no por la URL.
  const raiz = `/p/${proyecto.id}`;
  const clave = ['movimientos', proyecto.id, 'detalle', movimientoId];
  useCambiosEnVivo(proyecto.id, ['movimientos', 'entrada_diferencias', 'revisiones_entrada'], [clave]);

  const datos = useQuery({
    queryKey: clave,
    queryFn: async () => {
      const [mov, lineas, reversion, traslado, conteo] = await Promise.all([
        supabase
          .from('movimientos')
          .select(`*, proveedor:proveedores(nombre),
            registrado:perfiles!movimientos_registrado_por_fkey(nombre),
            persona:perfiles!movimientos_persona_usuario_id_fkey(nombre),
            requisicion:requisiciones(id, numero, titulo),
            compra:compras_urgentes(id, numero),
            frente:frentes(nombre),
            asignacion:movimiento_partida(partida_id),
            diferencias:entrada_diferencias(id, tipo, cantidad_pedida_base, cantidad_recibida_base,
              descripcion_hoja, nota, material:materiales(codigo, descripcion, unidad_base)),
            revision:revisiones_entrada(comentario, revisado_en, revisor:perfiles!revisiones_entrada_revisado_por_fkey(nombre))`)
          .eq('id', movimientoId!)
          .eq('proyecto_id', proyecto.id)
          .maybeSingle(),
        supabase
          .from('movimiento_lineas')
          .select(`id, cantidad, unidad, factor, delta_base,
            material:materiales(id, codigo, descripcion, unidad_base),
            req:requisicion_lineas(cantidad, unidad, factor, cantidad_comprada_base),
            costo:movimiento_lineas_costo(costo_unitario_base, valor, costo_estimado),
            valorizacion:valorizaciones(costo_nuevo, delta_valor, aplicado_a, registrado_en, nota, autor:perfiles!valorizaciones_registrado_por_fkey(nombre))`)
          .eq('movimiento_id', movimientoId!),
        supabase.from('movimientos').select('id, numero').eq('movimiento_revertido_id', movimientoId!).maybeSingle(),
        // Envío, llegada o cancelación de un traslado entre obras.
        supabase.from('traslados').select('id, numero, estado')
          .or(`movimiento_salida_id.eq.${movimientoId},movimiento_entrada_id.eq.${movimientoId},movimiento_cancelacion_id.eq.${movimientoId}`)
          .maybeSingle(),
        // Ajuste que salió de un conteo físico.
        supabase.from('conteos').select('id, numero').eq('movimiento_id', movimientoId!).maybeSingle(),
      ]);
      if (mov.error) throw mov.error;
      if (lineas.error) throw lineas.error;
      if (reversion.error) throw reversion.error;
      if (traslado.error) throw traslado.error;
      if (conteo.error) throw conteo.error;
      if (!mov.data) return null;
      let original: { id: string; numero: number; tipo: string } | null = null;
      if (mov.data.movimiento_revertido_id) {
        const o = await supabase.from('movimientos').select('id, numero, tipo').eq('id', mov.data.movimiento_revertido_id).maybeSingle();
        original = o.data ?? null;
      }
      return {
        mov: mov.data,
        lineas: lineas.data,
        // El costo llega vacío para quien no tiene «ver costos»: lo filtra la base.
        costos: new Map(lineas.data.flatMap((l) => {
          const c = uno(l.costo);
          return c ? [[l.id, c] as const] : [];
        })),
        revertidoPor: reversion.data,
        original,
        traslado: traslado.data,
        conteo: conteo.data,
      };
    },
  });

  const [comentario, setComentario] = useState('');
  const [motivo, setMotivo] = useState('');
  const [revirtiendo, setRevirtiendo] = useState(false);
  const [enviando, setEnviando] = useState<'revisar' | 'revertir' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (datos.isPending) return <Cargando />;
  if (datos.isError) return <ErrorDeCarga error={datos.error} reintentar={() => void datos.refetch()} />;
  if (!datos.data) {
    return (
      <div className="mx-auto grid max-w-md gap-4">
        <Vacio titulo="Movimiento no encontrado">No existe en este proyecto o no tienes acceso.</Vacio>
        <Link to={`${raiz}/movimientos`} className="boton">Ver movimientos</Link>
      </div>
    );
  }

  const { mov, lineas, costos, revertidoPor, original, traslado, conteo } = datos.data;
  const revision = uno(mov.revision);
  // Una entrada revertida ya no necesita revisión.
  const porRevisar = mov.requiere_revision && !revision && !revertidoPor;
  const puedeRevisar = puedeRevisarEntrada(proyecto.permisos);
  const activo = proyecto.estado === 'activo';
  // Un traslado entre obras se cancela desde Traslados y su llegada se corrige con un ajuste; el ajuste de un conteo tampoco se revierte.
  const puedeRevertir = proyecto.permisos.ajustes && activo && mov.tipo !== 'reversion' && !revertidoPor && !traslado && !conteo;
  const llegaDe = mov.tipo === 'traslado' && mov.destino?.startsWith('Llega de ') ? mov.destino.slice('Llega de '.length) : null;
  const conCostos = proyecto.permisos.verCostos && costos.size > 0;
  const persona = mov.persona?.nombre ?? mov.persona_nombre;
  const totalValor = lineas.reduce((s, l) => {
    const c = costos.get(l.id);
    return c ? s + Math.abs(Number(c.valor) + Number(uno(l.valorizacion)?.delta_valor ?? 0)) : s;
  }, 0);
  const valorizable = puedeValorizar(proyecto) && ['entrada', 'carga_inicial'].includes(mov.tipo) && !revertidoPor;

  async function revisar() {
    if (!comentario.trim()) {
      setError('Escribe un comentario: qué revisaste y qué se decidió.');
      return;
    }
    setEnviando('revisar');
    setError(null);
    const { error: e } = await supabase.rpc('revisar_entrada', { p_movimiento: mov.id, p_comentario: comentario.trim() });
    setEnviando(null);
    if (e) {
      setError(mensajeDeError(e));
      return;
    }
    setComentario('');
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['movimientos', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['inicio', proyecto.id] }),
    ]);
  }

  async function revertir() {
    if (!motivo.trim()) {
      setError('Escribe el motivo de la reversión.');
      return;
    }
    setEnviando('revertir');
    setError(null);
    const { data: nuevo, error: e } = await supabase.rpc('revertir_movimiento', { p_movimiento: mov.id, p_motivo: motivo.trim() }).setHeader(CABECERA_CLAVE_ENVIO, envio.clave);
    setEnviando(null);
    if (e) {
      setError(mensajeDeError(e));
      return;
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['movimientos', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['requisiciones', proyecto.id] }),
    ]);
    navigate(`${raiz}/movimientos/${nuevo}`, { state: { recien: true } });
  }

  const otraRuta =
    mov.tipo === 'entrada' ? `${raiz}/registrar/entrada`
      : ['salida', 'devolucion', 'traslado', 'ajuste'].includes(mov.tipo) ? `${raiz}/registrar/salida?tipo=${mov.tipo}`
        : null;
  const documento = mov.documento_numero ? `${DOCUMENTO[mov.documento_tipo ?? 'otro']} ${mov.documento_numero}` : null;

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <Link to={`${raiz}/movimientos`} className="text-sm text-tenue hover:text-tinta">← Movimientos</Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">{nombreTipoMovimiento(mov.tipo)} <span className="font-mono text-xl font-normal text-tenue">{numeroMovimiento(mov.numero)}</span></h1>
          {porRevisar && <Pill tipo="alerta">Por revisar</Pill>}
          {revision && <Pill tipo="ok">Revisada</Pill>}
          {revertidoPor && <Pill>Revertido</Pill>}
        </div>
        <p className="text-sm text-tenue">Registró {mov.registrado?.nombre ?? '—'} · {fmtFechaHora(mov.fecha)}</p>
      </div>

      {recien && (
        <Aviso tipo="ok">
          {mov.tipo === 'reversion' ? 'Reversión registrada. El inventario ya se corrigió.' : 'Registro guardado. El inventario ya se actualizó.'}
          {porRevisar && ' Quedó marcada para revisión del supervisor general y Compras.'}
          {otraRuta && <> <Link to={otraRuta} className="font-semibold underline">Registrar {OTRO[mov.tipo] ?? 'otro'} {nombreTipoMovimiento(mov.tipo).toLowerCase()}</Link></>}
        </Aviso>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid content-start gap-4">
          <dl className="tarjeta grid gap-3 p-4 sm:grid-cols-2">
            {mov.proveedor && <Dato etiqueta="Proveedor">{mov.proveedor.nombre}</Dato>}
            {documento && <Dato etiqueta="Documento">{documento}</Dato>}
            {mov.numero_oc && <Dato etiqueta="Orden de compra">{mov.numero_oc}</Dato>}
            {mov.requisicion && (
              <Dato etiqueta="Requisición">
                <Link className="underline" to={`${raiz}/requisiciones/${mov.requisicion.id}`}>{numeroRequisicion(mov.requisicion.numero)}</Link> · {mov.requisicion.titulo}
              </Dato>
            )}
            {mov.compra && <Dato etiqueta="Compra urgente"><Link className="font-medium underline" to={`${raiz}/compras-urgentes/${mov.compra.id}`}>{numeroMovimiento(mov.compra.numero)}</Link></Dato>}
            {mov.tipo === 'compra_urgente' && !mov.proveedor && mov.notas && <Dato etiqueta="Proveedor">{mov.notas}</Dato>}
            {persona && <Dato etiqueta={mov.tipo === 'devolucion' ? 'Devolvió' : mov.tipo === 'compra_urgente' ? 'Compró' : 'Retiró'}>{persona}</Dato>}
            {llegaDe ? <Dato etiqueta="De dónde llega">{llegaDe}</Dato>
              : mov.destino && <Dato etiqueta={mov.tipo === 'devolucion' ? 'De dónde regresa' : mov.tipo === 'traslado' ? 'A dónde va' : 'Para qué'}>{mov.destino}</Dato>}
            {conteo && (
              <Dato etiqueta="Conteo físico">
                <Link className="font-medium underline" to={`${raiz}/conteo/${conteo.id}`}>{numeroConteo(conteo.numero)}</Link>
              </Dato>
            )}
            {traslado && (
              <Dato etiqueta="Traslado entre obras">
                <Link className="font-medium underline" to={`${raiz}/traslados/${traslado.id}`}>{numeroTraslado(traslado.numero)}</Link> · <PillEstadoTraslado estado={traslado.estado} />
              </Dato>
            )}
            {mov.frente && <Dato etiqueta="Nivel o frente">{mov.frente.nombre}</Dato>}
            {mov.ubicacion_obra && <Dato etiqueta="Ubicación en obra">{mov.ubicacion_obra}</Dato>}
            {mov.motivo && <Dato etiqueta="Motivo">{mov.motivo}</Dato>}
            {original && <Dato etiqueta="Revierte a"><Link className="font-medium underline" to={`${raiz}/movimientos/${original.id}`}>{nombreTipoMovimiento(original.tipo)} {numeroMovimiento(original.numero)}</Link></Dato>}
            {revertidoPor && <Dato etiqueta="Revertido por"><Link className="font-medium underline" to={`${raiz}/movimientos/${revertidoPor.id}`}>Reversión {numeroMovimiento(revertidoPor.numero)}</Link></Dato>}
            {mov.notas && !(mov.tipo === 'compra_urgente' && !mov.proveedor) && <div className="sm:col-span-2"><Dato etiqueta="Notas">{mov.notas}</Dato></div>}
          </dl>
          {/* La partida de una entrada sin requisición se elige aquí; las demás la heredan de su requisición o compra urgente. */}
          {mov.tipo === 'entrada' && !mov.requisicion && (
            <PartidaDelRegistro tipo="movimiento" id={mov.id} partidaId={(Array.isArray(mov.asignacion) ? mov.asignacion[0] : mov.asignacion)?.partida_id ?? null} />
          )}

          <section className="grid gap-2">
            <h2 className="font-semibold">Materiales</h2>
            <ul className="tarjeta divide-y divide-linea">
              {lineas.map((l) => {
                const c = costos.get(l.id);
                const v = uno(l.valorizacion);
                const delta = Number(l.delta_base);
                const unidadBase = l.material?.unidad_base ?? l.unidad;
                return (
                  <li key={l.id} className="grid gap-1 px-3 py-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <Link to={`${raiz}/inventario/${l.material?.id}`} className="min-w-0 font-medium hover:underline">{l.material?.descripcion}</Link>
                      <span className={`num shrink-0 font-mono ${delta < 0 ? 'text-error' : 'text-ok'}`}>
                        {delta < 0 ? '−' : '+'}{fmtCantidad(Number(l.cantidad), l.unidad)}
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-3 text-xs text-tenue">
                      <span>
                        <span className="font-mono">{l.material?.codigo}</span>
                        {l.unidad !== unidadBase && <> · = {fmtCantidad(Math.abs(delta), unidadBase)}</>}
                        {l.req && (l.req.cantidad_comprada_base == null
                          ? <> · la OC pedía {fmtCantidad(Number(l.req.cantidad), l.req.unidad)}</>
                          : <> · se compraron {fmtCantidad(Math.round((Number(l.req.cantidad_comprada_base) / Number(l.req.factor)) * 10_000) / 10_000, l.req.unidad)}</>)}
                      </span>
                      {conCostos && c && (
                        <span className="num">
                          <Llave /> {v
                            ? <>{fmtCostoUnitario(Number(v.costo_nuevo))} por {unidadBase} · {fmtUsd(Math.abs(Number(c.valor) + Number(v.delta_valor)))}</>
                            : <>{fmtCostoUnitario(Number(c.costo_unitario_base))} por {unidadBase} · {fmtUsd(Math.abs(Number(c.valor)))}</>}
                          {c.costo_estimado && !v && <span className="font-semibold text-alerta"> · estimado</span>}
                        </span>
                      )}
                    </div>
                    {conCostos && v && (
                      <p className="text-right text-xs text-tenue">
                        Costo real registrado por {v.autor?.nombre ?? '—'} el {fmtFechaHora(v.registrado_en)} (antes {fmtCostoUnitario(Number(c?.costo_unitario_base))} estimado
                        {v.aplicado_a === 'consumo' ? '; la diferencia se sumó al consumo' : ''}){v.nota ? ` · «${v.nota}»` : ''}
                      </p>
                    )}
                    {conCostos && c?.costo_estimado && !v && valorizable && (
                      <CostoReal lineaId={l.id} unidad={l.unidad} alGuardar={async () => {
                        await Promise.all([
                          queryClient.invalidateQueries({ queryKey: ['movimientos', proyecto.id] }),
                          queryClient.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
                          queryClient.invalidateQueries({ queryKey: ['inicio', proyecto.id] }),
                          queryClient.invalidateQueries({ queryKey: ['frentes', proyecto.id, 'estado'] }),
                        ]);
                      }} />
                    )}
                  </li>
                );
              })}
            </ul>
            {conCostos && <p className="text-right text-sm text-tenue">Valor del movimiento: <b className="num text-tinta">{fmtUsd(totalValor)}</b> <Llave /></p>}
          </section>
          {mov.diferencias.length > 0 && (
            <section className="tarjeta grid min-w-0 gap-3 p-4">
              <h2 className="font-semibold" id="titulo-diferencias">Diferencias con la orden de compra</h2>
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-labelledby="titulo-diferencias">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-linea text-tenue">
                    <tr>
                      <th scope="col" className="p-2">Material</th>
                      <th scope="col" className="p-2">Tipo</th>
                      <th scope="col" className="p-2" title="Lo que faltaba por recibir de la OC al momento de esta entrada">Esperado</th>
                      <th scope="col" className="p-2">Recibido</th>
                      <th scope="col" className="p-2">Cómo venía en la hoja</th>
                      <th scope="col" className="p-2">Nota</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-linea">
                    {mov.diferencias.map((d) => (
                      <tr key={d.id} className="align-top">
                        <th scope="row" className="min-w-32 p-2 font-medium">
                          {d.material?.codigo}<span className="block font-normal">{d.material?.descripcion}</span>
                        </th>
                        <td className="p-2">{nombreDiferencia(d.tipo)}</td>
                        <td className="num whitespace-nowrap p-2">{fmtCantidad(d.cantidad_pedida_base, d.material?.unidad_base ?? '', true)}</td>
                        <td className="num whitespace-nowrap p-2">{fmtCantidad(d.cantidad_recibida_base, d.material?.unidad_base ?? '', true)}</td>
                        <td className="min-w-32 p-2">{d.descripcion_hoja ?? '—'}</td>
                        <td className="min-w-32 p-2">{d.nota ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        <aside className="grid content-start gap-4">
          {mov.comprobante_ruta && (
            <section className="grid gap-2">
              <h2 className="font-semibold">Comprobante</h2>
              <FotoComprobante ruta={mov.comprobante_ruta} />
            </section>
          )}

          {mov.requiere_revision && (
            <section className="tarjeta grid gap-2 p-4">
              <h2 className="font-semibold">Revisión de la entrada</h2>
              {revertidoPor && !revision ? (
                <p className="text-sm text-tenue">Esta entrada fue revertida: ya no necesita revisión.</p>
              ) : revision ? (
                <>
                  <p className="text-sm">{revision.comentario}</p>
                  <p className="text-xs text-tenue">{revision.revisor?.nombre} · {fmtFechaHora(revision.revisado_en)}</p>
                </>
              ) : (
                <>
                  <Aviso tipo="alerta">Esta entrada quedó marcada para revisión por diferencias con la orden de compra.</Aviso>
                  {puedeRevisar ? (
                    <>
                      <label className="grid gap-1">
                        <span className="etiqueta">Comentario</span>
                        <textarea className="campo min-h-20" value={comentario} onChange={(e) => setComentario(e.target.value)} disabled={!!enviando}
                          placeholder="Ej.: el proveedor entrega el segundo rollo la próxima semana." />
                      </label>
                      <button className="boton" onClick={() => void revisar()} disabled={!!enviando || !enLinea}>
                        {enviando === 'revisar' ? 'Guardando…' : 'Marcar revisada'}
                      </button>
                    </>
                  ) : (
                    <p className="text-xs text-tenue">El supervisor general o Compras revisa la entrada y deja un comentario.</p>
                  )}
                </>
              )}
            </section>
          )}

          {puedeRevertir && (
            <section className="tarjeta grid gap-2 p-4">
              <h2 className="font-semibold">¿Se registró mal?</h2>
              {!revirtiendo ? (
                <>
                  <p className="text-sm text-tenue">Revertir crea el movimiento contrario y deja el inventario como estaba. El original no se borra.</p>
                  <button className="boton justify-self-start border-error text-error" onClick={() => setRevirtiendo(true)}>Revertir…</button>
                </>
              ) : (
                <>
                  <label className="grid gap-1">
                    <span className="etiqueta">Motivo de la reversión</span>
                    <textarea className="campo min-h-20" value={motivo} autoFocus onChange={(e) => setMotivo(e.target.value)} disabled={!!enviando}
                      placeholder="Ej.: se registró en el proyecto equivocado." />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button className="boton border-error bg-error text-white hover:bg-error/90" onClick={() => void revertir()} disabled={!!enviando || !enLinea}>
                      {enviando === 'revertir' ? 'Revirtiendo…' : 'Confirmar reversión'}
                    </button>
                    <button className="boton border-linea" onClick={() => { setRevirtiendo(false); setMotivo(''); }} disabled={!!enviando}>Cancelar</button>
                  </div>
                </>
              )}
            </section>
          )}

          {error && <Aviso tipo="error">{error}</Aviso>}
        </aside>
      </div>
    </div>
  );
}
