import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtCantidad, fmtFechaHora } from '../lib/formato';
import { mensajeDeError } from '../lib/errores';
import { useEnLinea } from '../lib/useEnLinea';
import { leerNumero } from '../registrar/LineasMaterial';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { PillEstadoTraslado, numeroTraslado, puedeMoverTraslados, useTrasladosEnVivo } from './api';

const SELECT = `id, numero, estado, proyecto_id, proyecto_destino, origen_nombre, destino_nombre, motivo, notas,
  movimiento_salida_id, movimiento_entrada_id, movimiento_cancelacion_id,
  enviado_en, recibido_en, notas_recepcion, cancelado_en, motivo_cancelacion,
  enviador:perfiles!traslados_enviado_por_fkey(nombre),
  receptor:perfiles!traslados_recibido_por_fkey(nombre),
  cancelador:perfiles!traslados_cancelado_por_fkey(nombre),
  lineas:traslado_lineas(id, cantidad, unidad, cantidad_recibida, material:materiales(codigo, descripcion))`;

export function DetalleTraslado() {
  const proyecto = useProyecto();
  const { trasladoId } = useParams();
  const queryClient = useQueryClient();
  const enLinea = useEnLinea();
  const clave = ['traslados', proyecto.id, 'detalle', trasladoId];
  useTrasladosEnVivo(proyecto.id, [clave]);

  const consulta = useQuery({
    queryKey: clave,
    queryFn: async () => {
      const { data, error } = await supabase.from('traslados').select(SELECT).eq('id', trasladoId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [recibido, setRecibido] = useState<Record<string, string>>({});
  const [notas, setNotas] = useState('');
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);

  if (consulta.isPending) return <Cargando />;
  if (consulta.isError) return <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />;
  const t = consulta.data;
  if (!t) {
    return (
      <Vacio titulo="No se encontró el traslado">
        <Link to={`/p/${proyecto.id}/traslados`} className="font-medium underline">Volver a Traslados</Link>
      </Vacio>
    );
  }

  const sale = t.proyecto_id === proyecto.id;
  const llega = t.proyecto_destino === proyecto.id;
  const enCamino = t.estado === 'en_camino';
  const puedeRecibir = llega && enCamino && puedeMoverTraslados(proyecto);
  const puedeCancelar = sale && enCamino && puedeMoverTraslados(proyecto);

  const cantidadDe = (l: (typeof t.lineas)[number]) => recibido[l.id] ?? String(Number(l.cantidad));
  const leido = (l: (typeof t.lineas)[number]) => leerNumero(cantidadDe(l));
  const conDiferencia = t.lineas.filter((l) => { const n = leido(l); return n != null && n < Number(l.cantidad); });
  const invalidas = t.lineas.filter((l) => { const n = leido(l); return n == null || n < 0 || n > Number(l.cantidad); });
  const nadaLlega = t.lineas.every((l) => (leido(l) ?? 0) === 0);

  async function refrescar() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['traslados', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['movimientos', proyecto.id] }),
      queryClient.invalidateQueries({ queryKey: ['reportes', proyecto.id] }),
    ]);
  }

  async function recibir(e: FormEvent) {
    e.preventDefault();
    setIntento(true);
    setError(null);
    if (invalidas.length > 0 || nadaLlega || (conDiferencia.length > 0 && !notas.trim())) return;
    setGuardando(true);
    const { error: err } = await supabase.rpc('recibir_traslado', {
      p_traslado: t!.id,
      p_lineas: t!.lineas.map((l) => ({ linea_id: l.id, cantidad: leido(l) })),
      p_notas: notas.trim() || undefined,
    });
    setGuardando(false);
    if (err) { setError(mensajeDeError(err)); return; }
    setIntento(false);
    await refrescar();
  }

  async function cancelar(e: FormEvent) {
    e.preventDefault();
    setIntento(true);
    setError(null);
    if (!motivo.trim()) return;
    setGuardando(true);
    const { error: err } = await supabase.rpc('cancelar_traslado', { p_traslado: t!.id, p_motivo: motivo.trim() });
    setGuardando(false);
    if (err) { setError(mensajeDeError(err)); return; }
    setCancelando(false);
    setIntento(false);
    await refrescar();
  }

  const movimiento = (id: string | null, texto: string) =>
    id ? <Link to={`/p/${proyecto.id}/movimientos/${id}`} className="font-medium underline">{texto}</Link> : null;

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="grid gap-1">
        <Link to={`/p/${proyecto.id}/traslados`} className="text-sm text-tenue hover:text-tinta">← Traslados</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{sale ? `Envío a ${t.destino_nombre}` : `Llega de ${t.origen_nombre}`}</h1>
          <PillEstadoTraslado estado={t.estado} />
        </div>
        <p className="font-mono text-sm text-tenue">{numeroTraslado(t.numero)}</p>
      </div>

      <dl className="tarjeta grid gap-3 p-4 text-sm sm:grid-cols-2">
        <div><dt className="text-tenue">Sale de</dt><dd className="font-medium">{t.origen_nombre}</dd></div>
        <div><dt className="text-tenue">Va a</dt><dd className="font-medium">{t.destino_nombre}</dd></div>
        <div><dt className="text-tenue">Enviado</dt><dd>{fmtFechaHora(t.enviado_en)}{t.enviador?.nombre ? ` · ${t.enviador.nombre}` : ''}</dd></div>
        <div><dt className="text-tenue">Motivo</dt><dd>{t.motivo}</dd></div>
        {t.notas && <div className="sm:col-span-2"><dt className="text-tenue">Notas del envío</dt><dd>{t.notas}</dd></div>}
        {t.estado === 'recibido' && (
          <>
            <div><dt className="text-tenue">Recibido</dt><dd>{fmtFechaHora(t.recibido_en)}{t.receptor?.nombre ? ` · ${t.receptor.nombre}` : ''}</dd></div>
            {t.notas_recepcion && <div><dt className="text-tenue">Notas de la recepción</dt><dd>{t.notas_recepcion}</dd></div>}
          </>
        )}
        {t.estado === 'cancelado' && (
          <>
            <div><dt className="text-tenue">Cancelado</dt><dd>{fmtFechaHora(t.cancelado_en)}{t.cancelador?.nombre ? ` · ${t.cancelador.nombre}` : ''}</dd></div>
            <div><dt className="text-tenue">Por qué</dt><dd>{t.motivo_cancelacion}</dd></div>
          </>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1 sm:col-span-2">
          {sale && movimiento(t.movimiento_salida_id, 'Ver la salida de esta obra')}
          {sale && movimiento(t.movimiento_cancelacion_id, 'Ver la devolución al cancelar')}
          {llega && movimiento(t.movimiento_entrada_id, 'Ver la entrada a esta obra')}
        </div>
      </dl>

      {enCamino && llega && !puedeRecibir && (
        <Aviso>Este material viene en camino. Lo confirma el bodeguero o el residente de esta obra cuando llegue.</Aviso>
      )}
      {enCamino && sale && (
        <Aviso>Ya salió del inventario de esta obra. Entra a {t.destino_nombre} cuando allá confirmen lo que llegó.</Aviso>
      )}

      <form className="grid gap-3" onSubmit={(e) => void recibir(e)} noValidate>
        <h2 className="font-semibold">{puedeRecibir ? 'Qué llegó' : 'Materiales'}</h2>
        {puedeRecibir && <p className="text-sm text-tenue">Ya viene lleno con lo enviado. Si llegó menos, cambia la cantidad y explica la diferencia.</p>}
        <ul className="tarjeta divide-y divide-linea">
          {t.lineas.map((l) => {
            const enviado = Number(l.cantidad);
            const llego = l.cantidad_recibida == null ? null : Number(l.cantidad_recibida);
            const n = leido(l);
            const mal = intento && (n == null || n < 0 || n > enviado);
            return (
              <li key={l.id} className="grid gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <span className="min-w-0">
                  <b className="block leading-tight">{l.material?.descripcion}</b>
                  <span className="font-mono text-xs text-tenue">{l.material?.codigo} · enviado {fmtCantidad(enviado, l.unidad)}</span>
                  {llego != null && llego < enviado && (
                    <span className="block text-sm text-alerta">Llegaron {fmtCantidad(llego, l.unidad)} de {fmtCantidad(enviado, l.unidad)}</span>
                  )}
                </span>
                {puedeRecibir ? (
                  <label className="flex items-center gap-2">
                    <span className="text-sm text-tenue">Llegó</span>
                    <input className={`campo w-28 text-right ${mal ? 'border-error' : ''}`} inputMode="decimal" value={cantidadDe(l)}
                      aria-label={`Cantidad que llegó de ${l.material?.descripcion}`} disabled={guardando}
                      onChange={(e) => setRecibido((r) => ({ ...r, [l.id]: e.target.value }))} />
                    <span className="text-sm">{l.unidad}</span>
                  </label>
                ) : (
                  <b className="num font-mono sm:text-right">{fmtCantidad(llego ?? enviado, l.unidad)}</b>
                )}
              </li>
            );
          })}
        </ul>

        {puedeRecibir && (
          <>
            <label className="grid gap-1">
              <span className="etiqueta">{conDiferencia.length > 0 ? 'Por qué llegó menos' : 'Notas (opcional)'}</span>
              <textarea className={`campo min-h-16 ${intento && conDiferencia.length > 0 && !notas.trim() ? 'border-error' : ''}`}
                placeholder="Ej.: 2 tubos llegaron doblados y se quedaron en la otra obra." value={notas} disabled={guardando}
                onChange={(e) => setNotas(e.target.value)} />
            </label>
            {intento && invalidas.length > 0 && <Aviso tipo="error">Revisa las cantidades: van de 0 a lo enviado. Si llegó de más, recíbelo completo y registra un ajuste.</Aviso>}
            {intento && nadaLlega && <Aviso tipo="error">No puedes recibir cero de todo. Si no llegó nada, avisa a la obra que envió para que cancele el traslado.</Aviso>}
            {intento && conDiferencia.length > 0 && !notas.trim() && <Aviso tipo="error">Llegó menos de lo enviado: explica la diferencia.</Aviso>}
            {error && !cancelando && <Aviso tipo="error">{error}</Aviso>}
            {!enLinea && <Aviso tipo="error">Sin conexión. Cuando vuelva el internet podrás confirmar.</Aviso>}
            <button type="submit" className="boton-principal py-3 sm:justify-self-start" disabled={guardando || !enLinea}>
              {guardando ? 'Guardando…' : 'Confirmar lo que llegó'}
            </button>
          </>
        )}
      </form>

      {puedeCancelar && (
        cancelando ? (
          <form className="tarjeta grid gap-3 p-4" onSubmit={(e) => void cancelar(e)} noValidate>
            <h2 className="font-semibold">Cancelar el traslado</h2>
            <p className="text-sm text-tenue">El material vuelve al inventario de esta obra. Úsalo si no salió o si se envió a la obra equivocada.</p>
            <label className="grid gap-1">
              <span className="etiqueta">Por qué se cancela</span>
              <textarea className={`campo min-h-16 ${intento && !motivo.trim() ? 'border-error' : ''}`} value={motivo} disabled={guardando}
                autoFocus onChange={(e) => setMotivo(e.target.value)} />
            </label>
            {error && <Aviso tipo="error">{error}</Aviso>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="boton border-error text-error" disabled={guardando || !enLinea}>{guardando ? 'Cancelando…' : 'Cancelar traslado'}</button>
              <button type="button" className="boton" disabled={guardando} onClick={() => { setCancelando(false); setError(null); setIntento(false); }}>Volver</button>
            </div>
          </form>
        ) : (
          <button type="button" className="boton justify-self-start" onClick={() => { setCancelando(true); setError(null); setIntento(false); }}>Cancelar traslado…</button>
        )
      )}
    </div>
  );
}
