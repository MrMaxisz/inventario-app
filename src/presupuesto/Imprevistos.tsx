import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { leerNumero } from '../catalogo/api';
import { useFrentes } from '../frentes/api';
import { mensajeDeError } from '../lib/errores';
import { fmtFecha, fmtUsd, hoySV } from '../lib/formato';
import { supabase } from '../lib/supabase';
import { useEnLinea } from '../lib/useEnLinea';
import type { ProyectoActual } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { puedeCerrarImprevistos, puedeEditarImprevistos } from '../usuarios/permisos';
import { etiquetaPartida, refrescarPresupuesto, usePartidas } from './api';
import { ESTADOS_IMPREVISTO, useImprevistos, type EstadoImprevisto, type Imprevisto } from './apiImprevistos';

type Cierre = Exclude<EstadoImprevisto, 'abierto'>;
type Accion = { tipo: 'guardar'; fila?: Imprevisto } | { tipo: 'cerrar'; fila: Imprevisto; estado: Cierre };

export function Imprevistos({ proyecto }: { proyecto: ProyectoActual }) {
  const imprevistos = useImprevistos(proyecto.id, proyecto.permisos.verCostos);
  const [accion, setAccion] = useState<Accion | null>(null);
  const activo = proyecto.estado === 'activo';
  const puedeEditar = activo && puedeEditarImprevistos(proyecto.permisos);
  const puedeCerrar = activo && puedeCerrarImprevistos(proyecto.permisos);
  return (
    <section className="grid gap-3" aria-labelledby="titulo-imprevistos">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="titulo-imprevistos" className="text-lg font-semibold">Imprevistos</h2>
        {puedeEditar && !accion && <button className="boton-principal" type="button" onClick={() => setAccion({ tipo: 'guardar' })}>Registrar imprevisto</button>}
      </div>
      {accion && ((accion.tipo === 'guardar' && puedeEditar) || (accion.tipo === 'cerrar' && puedeCerrar)) &&
        <FormularioImprevisto proyecto={proyecto.id} accion={accion} cerrar={() => setAccion(null)} />}
      {imprevistos.isPending && <Cargando />}
      {imprevistos.isError && <ErrorDeCarga error={imprevistos.error} reintentar={() => void imprevistos.refetch()} />}
      {imprevistos.isSuccess && (imprevistos.data.length === 0 ? <Vacio titulo="Todavía no hay imprevistos" /> : (
        <ul className="tarjeta divide-y divide-linea">
          {imprevistos.data.map((fila) => (
            <li key={fila.id} className="grid gap-2 p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="min-w-0 wrap-break-word font-semibold">{fila.descripcion}</p>
                <p className="flex flex-wrap items-center gap-2">
                  <b className="num">{fmtUsd(fila.monto_estimado_usd)}</b>
                  <Pill tipo={fila.estado === 'abierto' ? 'alerta' : fila.estado === 'resuelto' ? 'ok' : 'neutro'}>
                    {ESTADOS_IMPREVISTO[fila.estado as EstadoImprevisto]}
                  </Pill>
                </p>
              </div>
              <p className="text-sm text-tenue">
                {[fila.frente?.nombre, fila.partida && etiquetaPartida(fila.partida), fmtFecha(fila.fecha), fila.autor?.nombre].filter(Boolean).join(' · ')}
              </p>
              {fila.nota_cierre && <p className="whitespace-pre-wrap text-sm">{fila.nota_cierre}</p>}
              {fila.estado === 'abierto' && !accion && (puedeEditar || puedeCerrar) && (
                <div className="flex flex-wrap gap-2">
                  {puedeEditar && <button className="boton" type="button" aria-label={'Editar ' + fila.descripcion} onClick={() => setAccion({ tipo: 'guardar', fila })}>Editar</button>}
                  {puedeCerrar && <>
                    <button className="boton" type="button" aria-label={'Marcar resuelto: ' + fila.descripcion} onClick={() => setAccion({ tipo: 'cerrar', fila, estado: 'resuelto' })}>Marcar resuelto</button>
                    <button className="boton" type="button" aria-label={'Descartar ' + fila.descripcion} onClick={() => setAccion({ tipo: 'cerrar', fila, estado: 'descartado' })}>Descartar</button>
                  </>}
                </div>
              )}
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}

function FormularioImprevisto({ proyecto, accion, cerrar }: { proyecto: string; accion: Accion; cerrar: () => void }) {
  const frentes = useFrentes(proyecto, accion.tipo === 'guardar');
  const partidas = usePartidas(proyecto);
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fila = accion.fila;
  const titulo = accion.tipo === 'cerrar' ? (accion.estado === 'resuelto' ? 'Marcar resuelto' : 'Descartar imprevisto')
    : fila ? 'Editar imprevisto' : 'Registrar imprevisto';

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!enLinea || ocupado) return;
    const datos = new FormData(e.currentTarget);
    setOcupado(true);
    setError(null);
    try {
      if (accion.tipo === 'cerrar') {
        const nota = String(datos.get('nota') ?? '').trim();
        if (!nota) throw new Error('Escribe la nota de cierre.');
        const { error: fallo } = await supabase.rpc('cerrar_imprevisto', { p_id: accion.fila.id, p_estado: accion.estado, p_nota: nota });
        if (fallo) throw fallo;
      } else {
        const descripcion = String(datos.get('descripcion') ?? '').trim();
        const monto = leerNumero(String(datos.get('monto') ?? ''));
        if (!descripcion) throw new Error('Escribe la descripción del imprevisto.');
        if (monto == null || monto < 0.01) throw new Error('Escribe un monto estimado de al menos $0.01.');
        const { error: fallo } = await supabase.rpc('guardar_imprevisto', {
          p_id: fila?.id, p_proyecto: proyecto, p_descripcion: descripcion, p_monto: monto,
          p_frente: String(datos.get('frente') || '') || undefined,
          p_partida: String(datos.get('partida') || '') || undefined,
          p_fecha: String(datos.get('fecha') || '') || undefined,
        });
        if (fallo) throw fallo;
      }
      await refrescarPresupuesto(qc, proyecto);
      cerrar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  const cargandoListas = accion.tipo === 'guardar' && (!frentes.isSuccess || !partidas.isSuccess);
  return (
    <form className="tarjeta grid gap-3 p-4" onSubmit={(e) => void guardar(e)}>
      <h3 className="font-semibold">{titulo}</h3>
      <fieldset className="grid gap-3" disabled={ocupado}>
        {accion.tipo === 'cerrar' ? (
          <>
            <p className="text-sm">{accion.fila.descripcion}</p>
            <label className="grid gap-1"><span className="etiqueta">Nota de cierre</span>
              <textarea className="campo" name="nota" required autoFocus rows={2} />
            </label>
          </>
        ) : (
          <>
            <label className="grid gap-1"><span className="etiqueta">Descripción</span>
              <textarea className="campo" name="descripcion" required autoFocus defaultValue={fila?.descripcion} rows={2} />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1"><span className="etiqueta">Monto estimado en USD</span>
                <input className="campo" name="monto" required inputMode="decimal" defaultValue={fila?.monto_estimado_usd} />
              </label>
              <label className="grid gap-1"><span className="etiqueta">Fecha</span>
                <input className="campo" name="fecha" required type="date" defaultValue={fila?.fecha ?? hoySV()} />
              </label>
              {frentes.isSuccess && <label className="grid gap-1"><span className="etiqueta">Nivel o frente (opcional)</span>
                <select className="campo" name="frente" defaultValue={fila?.frente_id ?? ''}><option value="">Sin frente</option>
                  {frentes.data.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
                </select>
              </label>}
              {partidas.isSuccess && <label className="grid gap-1"><span className="etiqueta">Partida (opcional)</span>
                <select className="campo" name="partida" defaultValue={fila?.partida_id ?? ''}><option value="">Sin partida</option>
                  {partidas.data.map((p) => <option key={p.id} value={p.id}>{etiquetaPartida(p)}</option>)}
                </select>
              </label>}
            </div>
            {(frentes.isPending || partidas.isPending) && <Cargando />}
            {frentes.isError && <ErrorDeCarga error={frentes.error} reintentar={() => void frentes.refetch()} />}
            {partidas.isError && <ErrorDeCarga error={partidas.error} reintentar={() => void partidas.refetch()} />}
          </>
        )}
      </fieldset>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!enLinea && <Aviso>Vuelve a conectarte para guardar los cambios.</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button className="boton-principal" type="submit" disabled={ocupado || !enLinea || cargandoListas}>
          {ocupado ? 'Guardando…' : accion.tipo === 'cerrar' ? titulo : 'Guardar imprevisto'}
        </button>
        <button className="boton" type="button" disabled={ocupado} onClick={cerrar}>Cancelar</button>
      </div>
    </form>
  );
}
