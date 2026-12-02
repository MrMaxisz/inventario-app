import { useState, type ReactNode } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { supabase, type RolProyecto } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { nombreRol } from '../lib/formato';
import { Aviso, Pill } from '../ui/Estados';
import { PERMISOS, ROLES, asignacionPorDefecto, iguales, limpiar, permisosActivos, permitido, type Asignacion } from './permisos';

/** Guarda (crea o cambia) el rol y los permisos de una persona en un proyecto. Solo admin (RLS). */
export async function guardarAsignacion(proyectoId: string, usuarioId: string, a: Asignacion) {
  const { error } = await supabase.from('proyecto_miembros').upsert({ proyecto_id: proyectoId, usuario_id: usuarioId, ...limpiar(a) }, { onConflict: 'proyecto_id,usuario_id' });
  if (error) throw error;
}

export async function quitarAsignacion(proyectoId: string, usuarioId: string) {
  const { error } = await supabase.from('proyecto_miembros').delete().eq('proyecto_id', proyectoId).eq('usuario_id', usuarioId);
  if (error) throw error;
}

/** Después de cambiar equipos: listas, permisos del proyecto abierto y encabezados. */
export const refrescarEquipos = (qc: QueryClient) =>
  Promise.all(['equipo', 'asignaciones', 'usuarios', 'proyecto', 'mis-proyectos'].map((k) => qc.invalidateQueries({ queryKey: [k] })));

/** Rol y los cinco permisos. Al elegir el rol se proponen sus permisos; el admin los cambia. */
export function EditorAsignacion({ valor, cambiar, id }: { valor: Asignacion | null; cambiar: (a: Asignacion) => void; id: string }) {
  const rol = valor?.rol;
  return (
    <div className="grid gap-3">
      <label className="grid gap-1">
        <span className="etiqueta">Rol en el proyecto</span>
        <select id={`${id}-rol`} className="campo" value={rol ?? ''} required onChange={(e) => cambiar(asignacionPorDefecto(e.target.value as RolProyecto))}>
          {!rol && <option value="" disabled>Elige un rol…</option>}
          {ROLES.map((r) => <option key={r.valor} value={r.valor}>{r.nombre}</option>)}
        </select>
        {rol && <span className="text-xs text-tenue">{ROLES.find((r) => r.valor === rol)?.detalle}</span>}
      </label>
      {valor && (
        <fieldset className="grid gap-1">
          <legend className="etiqueta mb-1">Permisos</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {PERMISOS.map((p) => {
              const ok = permitido(p.clave, valor.rol);
              return (
                <label key={p.clave} className={`flex items-start gap-2.5 rounded-md border border-linea px-3 py-2 ${ok ? 'cursor-pointer hover:bg-suave' : 'cursor-not-allowed opacity-60'}`}>
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-tinta" disabled={!ok}
                    checked={ok && valor[p.clave]} onChange={(e) => cambiar({ ...valor, [p.clave]: e.target.checked })} />
                  <span className="grid">
                    <span className="text-sm font-medium">{p.nombre}{p.clave === 'ver_costos' && ' 🔑'}</span>
                    <span className="text-xs text-tenue">{ok ? p.detalle : `No disponible para ${nombreRol(valor.rol)}`}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
}

/** Rol y permisos en una línea, para listas. */
export function ResumenAsignacion({ a }: { a: Asignacion }) {
  const activos = permisosActivos(a);
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Pill tipo="ok">{nombreRol(a.rol)}</Pill>
      {activos.length === 0 ? <span className="text-xs text-tenue">sin permisos extra</span> : activos.map((n) => <Pill key={n}>{n}</Pill>)}
    </span>
  );
}

/**
 * Una asignación (persona en un proyecto) que el admin puede editar o quitar.
 * Quien no es admin solo la ve.
 */
export function TarjetaAsignacion({ id, titulo, extra, asignacion, editable, guardar, quitar, avisoQuitar, esEncargado = false }: {
  id: string; titulo: ReactNode; extra?: ReactNode; asignacion: Asignacion; editable: boolean;
  guardar: (a: Asignacion) => Promise<void>; quitar: () => Promise<void>; avisoQuitar: string;
  /** Es el encargado de bodega del proyecto: se avisa si el nuevo rol no es de bodega. */
  esEncargado?: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState(asignacion);
  const [confirmarQuitar, setConfirmarQuitar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function correr(fn: () => Promise<void>) {
    setOcupado(true);
    setError(null);
    try {
      await fn();
      setEditando(false);
      setConfirmarQuitar(false);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li className="tarjeta grid gap-3 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid min-w-0 gap-1.5">
          <div className="min-w-0">{titulo}</div>
          {!editando && <ResumenAsignacion a={asignacion} />}
          {extra}
        </div>
        {editable && !editando && (
          <button type="button" className="boton px-3 py-1 text-sm" onClick={() => { setBorrador(asignacion); setEditando(true); }}>Editar</button>
        )}
      </div>
      {editando && (
        <div className="grid gap-3 border-t border-linea pt-3">
          <EditorAsignacion id={id} valor={borrador} cambiar={setBorrador} />
          {esEncargado && borrador.rol !== 'bodeguero' && borrador.rol !== 'residente' && (
            <Aviso tipo="alerta">Con este rol deja de ser el encargado de bodega; lo hará el residente hasta que elijas otro.</Aviso>
          )}
          {error && <Aviso tipo="error">{error}</Aviso>}
          {confirmarQuitar ? (
            <div className="grid gap-2 rounded-md bg-error-fondo p-3">
              <p className="text-sm text-error">{avisoQuitar}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="boton border-error text-error" disabled={ocupado} onClick={() => void correr(quitar)}>{ocupado ? 'Quitando…' : 'Sí, quitar'}</button>
                <button type="button" className="boton" onClick={() => setConfirmarQuitar(false)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="boton-principal" disabled={ocupado || iguales(borrador, asignacion)} onClick={() => void correr(() => guardar(borrador))}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
              <button type="button" className="boton" onClick={() => { setEditando(false); setError(null); }}>Cancelar</button>
              <button type="button" className="ml-auto text-sm font-medium text-error hover:underline" onClick={() => setConfirmarQuitar(true)}>Quitar del proyecto</button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
