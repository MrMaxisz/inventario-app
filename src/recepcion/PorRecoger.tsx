import { useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtCantidad, fmtFecha, fmtFechaHora } from '../lib/formato';
import { subirComprobante } from '../lib/fotos';
import { mensajeDeError } from '../lib/errores';
import { useEnLinea } from '../lib/useEnLinea';
import { useProyecto } from '../proyectos/proyecto';
import { CampoFoto, type FotoLista } from '../registrar/CampoFoto';
import { numeroRequisicion } from '../requisiciones/comun';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { clavePorRecoger, puedeVerPorRecoger, usePorRecoger } from './api';

function MarcarRecogido({ requisicionId }: { requisicionId: string }) {
  const proyecto = useProyecto();
  const cliente = useQueryClient();
  const enLinea = useEnLinea();
  const [abierto, setAbierto] = useState(false);
  const [notas, setNotas] = useState('');
  const [foto, setFoto] = useState<FotoLista | null>(null);
  const [procesandoFoto, setProcesandoFoto] = useState(false);
  const [paso, setPaso] = useState<'editando' | 'subiendo' | 'guardando'>('editando');
  const [error, setError] = useState<string | null>(null);
  const [confirmado, setConfirmado] = useState(false);
  const fotoSubida = useRef<{ blob: Blob; ruta: string } | null>(null);
  const ocupado = paso !== 'editando';

  function cerrar() {
    setNotas('');
    setFoto(null);
    setError(null);
    setAbierto(false);
    fotoSubida.current = null;
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (ocupado || procesandoFoto || !enLinea) return;
    setError(null);
    try {
      let ruta = foto && fotoSubida.current?.blob === foto.blob ? fotoSubida.current.ruta : null;
      if (foto && !ruta) {
        setPaso('subiendo');
        ruta = await subirComprobante(proyecto.id, foto.blob, 'recolecciones');
        fotoSubida.current = { blob: foto.blob, ruta };
      }
      setPaso('guardando');
      const { error } = await supabase.rpc('registrar_recoleccion', {
        p_requisicion: requisicionId,
        ...(notas.trim() ? { p_notas: notas.trim() } : {}),
        ...(ruta ? { p_foto_ruta: ruta } : {}),
      });
      if (error) throw error;
      cerrar();
      setConfirmado(true);
      await cliente.invalidateQueries({ queryKey: clavePorRecoger(proyecto.id) });
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setPaso('editando');
    }
  }

  if (!abierto) return (
    <div className="grid gap-2">
      {confirmado && <Aviso tipo="ok">Se guardó la recolección.</Aviso>}
      <button type="button" className="boton-principal justify-self-start py-3"
        onClick={() => { setConfirmado(false); setAbierto(true); }}>
        Marcar recogido
      </button>
    </div>
  );

  return (
    <form className="grid gap-3 border-t border-linea pt-4" onSubmit={(e) => void guardar(e)}>
      <label className="grid gap-1">
        <span className="etiqueta">Nota (opcional)</span>
        <textarea className="campo min-h-20" autoFocus value={notas} disabled={ocupado} onChange={(e) => setNotas(e.target.value)} />
      </label>
      <CampoFoto etiqueta="Foto de la hoja de entrega (opcional)" foto={foto} cambiar={setFoto}
        deshabilitado={ocupado} alProcesar={setProcesandoFoto} />
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!enLinea && <Aviso tipo="error">Sin conexión. Revisa tu internet para guardar la recolección.</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="boton-principal py-3" disabled={ocupado || procesandoFoto || !enLinea}>
          {paso === 'subiendo' ? 'Subiendo foto…' : paso === 'guardando' ? 'Guardando…' : 'Guardar recolección'}
        </button>
        <button type="button" className="boton" disabled={ocupado || procesandoFoto} onClick={cerrar}>Cancelar</button>
      </div>
    </form>
  );
}

export function PorRecoger() {
  const proyecto = useProyecto();
  const lista = usePorRecoger(proyecto);
  const puedeMarcar = proyecto.estado === 'activo' &&
    (proyecto.permisos.bodega || proyecto.permisos.rol === 'transporte');

  if (!puedeVerPorRecoger(proyecto.permisos)) return <Vacio titulo="No tienes acceso a la lista de recolección" />;
  if (lista.isPending) return <Cargando />;
  if (lista.isError) return <ErrorDeCarga error={lista.error} reintentar={() => void lista.refetch()} />;

  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      <h1 className="text-2xl font-bold">Por recoger</h1>
      {lista.data.length === 0 && <Vacio titulo="No hay nada pendiente de recoger" />}
      {lista.data.map((lineas) => {
        const r = lineas[0]!;
        return (
          <article key={r.requisicion_id} className="tarjeta grid min-w-0 gap-4 p-4">
            <header className="grid gap-2">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="break-words text-xl font-bold">{numeroRequisicion(r.numero)} · {r.titulo}</h2>
                <Pill tipo={r.recogido_sin_recibir ? 'ok' : r.transporte === 'recoger' ? 'alerta' : 'neutro'}>
                  {r.recogido_sin_recibir ? 'Recogido · falta recibir en bodega' :
                    r.transporte === 'recoger' ? 'Hay que recoger' :
                    r.transporte === 'incluido' || r.transporte === 'cobrado' ? 'Lo entrega el proveedor' : 'Transporte sin confirmar'}
                </Pill>
              </div>
              <p className="text-sm text-tenue">
                {r.numero_oc ? <>OC {r.numero_oc}</> : 'Sin número de OC'}
                {r.necesaria_para && <> · Se necesita para el {fmtFecha(r.necesaria_para)}</>}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-semibold">{r.proveedor ?? 'Proveedor sin asignar'}</span>
                {r.proveedor_contacto && <span className="text-sm">{r.proveedor_contacto}</span>}
                {r.proveedor_telefono && <a className="py-1 text-sm underline" href={`tel:${r.proveedor_telefono}`}>{r.proveedor_telefono}</a>}
              </div>
            </header>
            <ul className="grid gap-2">
              {lineas.map((l, i) => (
                <li key={`${l.material_codigo}-${i}`} className="grid gap-2 rounded-lg bg-suave p-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="grid min-w-0 gap-1 break-words">
                    <span className="font-mono text-sm font-semibold">{l.material_codigo}</span>
                    <span className="text-lg font-semibold leading-snug">{l.material_descripcion}</span>
                    {l.descripcion_proveedor && <span className="text-sm text-tenue">El proveedor lo llama: {l.descripcion_proveedor}</span>}
                    {l.frente && <span className="text-sm text-tenue">Frente: {l.frente}</span>}
                  </div>
                  <p className="num self-center text-xl font-bold">{fmtCantidad(l.cantidad_pendiente, l.unidad, true)}</p>
                </li>
              ))}
            </ul>
            {r.ultima_recoleccion_en && (
              <p className="text-sm text-tenue">Última recolección · {r.ultima_recoleccion_por ?? 'Usuario'} · {fmtFechaHora(r.ultima_recoleccion_en)}</p>
            )}
            {puedeMarcar && <MarcarRecogido requisicionId={r.requisicion_id} />}
          </article>
        );
      })}
    </div>
  );
}
