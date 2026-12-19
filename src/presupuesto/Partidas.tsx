import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { mensajeDeError } from '../lib/errores';
import { fmtUsd } from '../lib/formato';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Llave, Pill } from '../ui/Estados';
import {
  asignarPartida, disponible, etiquetaPartida, puedeAsignarPartida, semaforo, useEstadoPartidas, usePartidas,
  type EstadoPartida,
} from './api';

/** Pill con el semáforo de una partida. */
export function PillPartida({ e }: { e: EstadoPartida }) {
  const s = semaforo(e);
  if (s === 'excedida') return <Pill tipo="error">Excedida</Pill>;
  if (s === 'por_agotarse') return <Pill tipo="alerta">Por agotarse</Pill>;
  if (s === 'sin_monto') return <Pill>Sin monto</Pill>;
  return <Pill tipo="ok">Con saldo</Pill>;
}

/** Selector de partida para formularios (solo nombres, lo ve todo el equipo). */
export function SelectorPartida({ valor, cambiar, id = 'partida', disabled }: { valor: string; cambiar: (v: string) => void; id?: string; disabled?: boolean }) {
  const proyecto = useProyecto();
  const partidas = usePartidas(proyecto.id);
  if (!partidas.data || partidas.data.length === 0) return null;
  return (
    <label className="grid gap-1">
      <span className="etiqueta">Partida del presupuesto{partidas.data.length > 1 ? '' : ' (única)'}</span>
      <select id={id} className="campo" value={valor} disabled={disabled} onChange={(e) => cambiar(e.target.value)}>
        {partidas.data.length > 1 && <option value="">Sin partida (la asigna Compras o el supervisor general)</option>}
        {partidas.data.map((p) => <option key={p.id} value={p.id}>{etiquetaPartida(p)}</option>)}
      </select>
    </label>
  );
}

/**
 * Partida de un registro (requisición, compra urgente o entrada): muestra cuál es,
 * cuánto le queda (con «ver costos») y deja cambiarla a quien puede.
 */
export function PartidaDelRegistro({ tipo, id, partidaId, montoNuevo }: {
  tipo: 'requisicion' | 'compra_urgente' | 'movimiento';
  id: string;
  partidaId: string | null;
  /** Monto que se está por comprometer (aviso si pasa del disponible). */
  montoNuevo?: number;
}) {
  const proyecto = useProyecto();
  const qc = useQueryClient();
  const partidas = usePartidas(proyecto.id);
  const estado = useEstadoPartidas(proyecto.id, proyecto.permisos.verCostos);
  const [cambiando, setCambiando] = useState(false);
  const [elegida, setElegida] = useState(partidaId ?? '');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  if (!partidas.data || partidas.data.length === 0) return null;
  const actual = partidas.data.find((p) => p.id === partidaId);
  const e = estado.data?.find((x) => x.partida_id === (partidaId ?? null));
  const libre = e ? disponible(e) : null;
  const pasaria = montoNuevo != null && libre != null && montoNuevo > libre + 0.005;

  async function guardar() {
    setError(null);
    setGuardando(true);
    try {
      await asignarPartida(tipo, id, elegida || null);
      // La partida aparece en varias pantallas (detalle, listas, presupuesto): se refresca todo.
      await qc.invalidateQueries();
      setCambiando(false);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="grid gap-2 rounded-md border border-linea px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span className="text-tenue">Partida: </span>
          <b>{actual ? etiquetaPartida(actual) : 'Sin partida'}</b>
          {e && proyecto.permisos.verCostos && e.partida_id && (
            <span className="ml-2 inline-flex items-center gap-1.5 text-tenue">
              <PillPartida e={e} /> disponible {fmtUsd(libre)} de {fmtUsd(e.materiales_usd)} <Llave />
            </span>
          )}
        </span>
        {puedeAsignarPartida(proyecto) && !cambiando && (
          <button type="button" className="text-tenue underline hover:text-tinta" onClick={() => { setElegida(partidaId ?? ''); setCambiando(true); }}>Cambiar</button>
        )}
      </div>
      {pasaria && (
        <Aviso tipo="alerta">
          Esta compra ({fmtUsd(montoNuevo)}) pasa del disponible de materiales de la partida ({fmtUsd(libre)}). Se puede registrar igual; queda marcada como excedida en el presupuesto.
        </Aviso>
      )}
      {cambiando && (
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1">
            <span className="etiqueta">Nueva partida</span>
            <select id={`cambiar-partida-${id}`} className="campo" value={elegida} onChange={(ev) => setElegida(ev.target.value)}>
              <option value="">Sin partida</option>
              {partidas.data.map((p) => <option key={p.id} value={p.id}>{etiquetaPartida(p)}</option>)}
            </select>
          </label>
          <button type="button" className="boton-principal" disabled={guardando} onClick={() => void guardar()}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          <button type="button" className="boton" onClick={() => setCambiando(false)}>Cancelar</button>
        </div>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  );
}
