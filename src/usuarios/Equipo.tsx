import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { useSesion } from '../auth/sesion';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { EditorAsignacion, TarjetaAsignacion, guardarAsignacion, quitarAsignacion, refrescarEquipos } from './EditorAsignacion';
import { ROLES, deFila, type Asignacion } from './permisos';

const ORDEN = ROLES.map((r) => r.valor);

/** Equipo del proyecto: todos lo ven; solo el admin asigna roles y permisos. */
export function Equipo() {
  const proyecto = useProyecto();
  const { perfil } = useSesion();
  const esAdmin = proyecto.permisos.esAdmin;
  const qc = useQueryClient();

  const equipo = useQuery({
    queryKey: ['equipo', proyecto.id],
    queryFn: async () => {
      const [miembros, proy] = await Promise.all([
        supabase.from('proyecto_miembros').select('*, perfil:perfiles!proyecto_miembros_usuario_id_fkey(id, nombre, correo, telefono, activo)').eq('proyecto_id', proyecto.id),
        supabase.from('proyectos').select('encargado_bodega_id').eq('id', proyecto.id).single(),
      ]);
      if (miembros.error) throw miembros.error;
      if (proy.error) throw proy.error;
      const lista = [...miembros.data].sort((a, b) => ORDEN.indexOf(a.rol) - ORDEN.indexOf(b.rol) || a.perfil.nombre.localeCompare(b.perfil.nombre, 'es'));
      return { miembros: lista, encargadoId: proy.data.encargado_bodega_id };
    },
  });

  if (equipo.isPending) return <Cargando />;
  if (equipo.isError) return <ErrorDeCarga error={equipo.error} reintentar={() => void equipo.refetch()} />;
  const { miembros, encargadoId } = equipo.data;

  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">Equipo</h1>
        <p className="text-sm text-tenue">
          {esAdmin
            ? 'Cada persona tiene un rol en este proyecto y hasta cinco permisos. Los cambios valen al instante.'
            : 'Quiénes trabajan en este proyecto y qué puede hacer cada uno. Los cambios los hace el administrador.'}
        </p>
      </div>

      <EncargadoBodega miembros={miembros} encargadoId={encargadoId} editable={esAdmin} />

      <section className="grid gap-3">
        <h2 className="font-semibold">{miembros.length} {miembros.length === 1 ? 'persona' : 'personas'}</h2>
        {miembros.length === 0 ? <Vacio titulo="Nadie asignado todavía">{esAdmin ? 'Agrega a la primera persona abajo.' : null}</Vacio> : (
          <ul className="grid gap-2">
            {miembros.map((m) => (
              <TarjetaAsignacion
                key={m.usuario_id}
                id={`m-${m.usuario_id}`}
                editable={esAdmin}
                esEncargado={m.usuario_id === encargadoId}
                asignacion={deFila(m)}
                titulo={
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {esAdmin ? <Link to={`/admin/usuarios/${m.usuario_id}`} className="font-semibold hover:underline">{m.perfil.nombre}</Link> : <span className="font-semibold">{m.perfil.nombre}</span>}
                    {m.usuario_id === perfil?.id && <span className="text-xs text-tenue">(tú)</span>}
                    {m.usuario_id === encargadoId && <Pill tipo="alerta">Encargado de bodega</Pill>}
                    {!m.perfil.activo && <Pill tipo="error">Desactivado</Pill>}
                    <span className="w-full truncate text-xs text-tenue">{m.perfil.correo}{m.perfil.telefono ? ` · ${m.perfil.telefono}` : ''}</span>
                  </div>
                }
                avisoQuitar={`${m.perfil.nombre} dejará de ver este proyecto. Lo que ya registró se conserva.${m.usuario_id === encargadoId ? ' También deja de ser el encargado de bodega.' : ''}`}
                guardar={async (a) => { await guardarAsignacion(proyecto.id, m.usuario_id, a); await refrescarEquipos(qc); }}
                quitar={async () => { await quitarAsignacion(proyecto.id, m.usuario_id); await refrescarEquipos(qc); }}
              />
            ))}
          </ul>
        )}
      </section>

      {esAdmin && <AgregarPersona yaEstan={new Set(miembros.map((m) => m.usuario_id))} />}
    </div>
  );
}

type Miembro = { usuario_id: string; rol: string; perfil: { nombre: string; activo: boolean } };

function EncargadoBodega({ miembros, encargadoId, editable }: { miembros: Miembro[]; encargadoId: string | null; editable: boolean }) {
  const proyecto = useProyecto();
  const qc = useQueryClient();
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const candidatos = miembros.filter((m) => (m.rol === 'bodeguero' || m.rol === 'residente') && m.perfil.activo);
  const actual = miembros.find((m) => m.usuario_id === encargadoId);

  async function cambiar(id: string) {
    setGuardando(true);
    setEstado(null);
    const { error } = await supabase.from('proyectos').update({ encargado_bodega_id: id || null }).eq('id', proyecto.id);
    setGuardando(false);
    if (error) return setEstado({ tipo: 'error', texto: mensajeDeError(error) });
    await refrescarEquipos(qc);
    setEstado({ tipo: 'ok', texto: 'Guardado.' });
  }

  return (
    <section className="tarjeta grid gap-2 p-4">
      <h2 className="font-semibold">Encargado de bodega</h2>
      {editable ? (
        <>
          <select id="encargado-bodega" className="campo sm:max-w-sm" value={encargadoId ?? ''} disabled={guardando} onChange={(e) => void cambiar(e.target.value)}>
            <option value="">Sin encargado (lo hace el residente)</option>
            {candidatos.map((m) => <option key={m.usuario_id} value={m.usuario_id}>{m.perfil.nombre}</option>)}
          </select>
          <p className="text-xs text-tenue">Se elige entre los bodegueros y residentes del proyecto.</p>
          {estado && <Aviso tipo={estado.tipo}>{estado.texto}</Aviso>}
        </>
      ) : (
        <p className="text-sm">{actual?.perfil.nombre ?? 'Sin encargado: lo hace el residente.'}</p>
      )}
    </section>
  );
}

function AgregarPersona({ yaEstan }: { yaEstan: Set<string> }) {
  const proyecto = useProyecto();
  const qc = useQueryClient();
  const [usuarioId, setUsuarioId] = useState('');
  const [asignacion, setAsignacion] = useState<Asignacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const personas = useQuery({
    queryKey: ['equipo', 'personas'],
    queryFn: async () => {
      const { data, error: err } = await supabase.from('perfiles').select('id, nombre, correo').eq('activo', true).order('nombre');
      if (err) throw err;
      return data;
    },
  });
  const disponibles = (personas.data ?? []).filter((p) => !yaEstan.has(p.id));

  async function agregar(e: FormEvent) {
    e.preventDefault();
    if (!usuarioId || !asignacion) return setError('Elige a la persona y su rol.');
    setGuardando(true);
    setError(null);
    try {
      await guardarAsignacion(proyecto.id, usuarioId, asignacion);
      await refrescarEquipos(qc);
      setUsuarioId('');
      setAsignacion(null);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="tarjeta grid gap-3 p-4">
      <h2 className="font-semibold">Agregar persona al proyecto</h2>
      <form className="grid gap-3" onSubmit={agregar}>
        <label className="grid gap-1">
          <span className="etiqueta">Persona</span>
          <select id="agregar-persona" className="campo" value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} disabled={personas.isPending}>
            <option value="">{personas.isPending ? 'Cargando…' : disponibles.length ? 'Elige una persona…' : 'Ya están todos los usuarios activos'}</option>
            {disponibles.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {p.correo}</option>)}
          </select>
          <span className="text-xs text-tenue">¿No aparece? <Link to="/admin/usuarios?invitar=1" className="font-medium text-tinta underline">Invítala primero</Link>.</span>
        </label>
        {usuarioId && <EditorAsignacion id="nuevo" valor={asignacion} cambiar={setAsignacion} />}
        {error && <Aviso tipo="error">{error}</Aviso>}
        <div><button className="boton-principal" type="submit" disabled={guardando || !usuarioId || !asignacion}>{guardando ? 'Agregando…' : 'Agregar al proyecto'}</button></div>
      </form>
    </section>
  );
}
