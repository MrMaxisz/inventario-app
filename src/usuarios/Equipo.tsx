import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { useSesion } from '../auth/sesion';
import { encargadosBodega, encargadosObra, textoBodega, useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio, rangoGlobal } from '../ui/Estados';
import { EditorAsignacion, TarjetaAsignacion, guardarAsignacion, quitarAsignacion, refrescarEquipos } from './EditorAsignacion';
import { ROLES, deFila, type Asignacion } from './permisos';
import { contactosDe } from '../lib/contactos';

const ORDEN = ROLES.map((r) => r.valor);

/** Equipo del proyecto: todos lo ven; solo el admin asigna roles y permisos. */
export function Equipo() {
  const proyecto = useProyecto();
  const { perfil, esInvitado } = useSesion();
  const esAdmin = proyecto.permisos.esAdmin;
  const qc = useQueryClient();

  const equipo = useQuery({
    queryKey: ['equipo', proyecto.id],
    queryFn: async () => {
      const miembros = await supabase.from('proyecto_miembros').select('*, perfil:perfiles!proyecto_miembros_usuario_id_fkey(id, nombre, activo, es_admin, es_ceo)').eq('proyecto_id', proyecto.id);
      if (miembros.error) throw miembros.error;
      const contactos = await contactosDe(miembros.data.map((m) => m.usuario_id));
      return miembros.data.map((m) => ({ ...m, contacto: contactos.get(m.usuario_id) ?? null })).sort((a, b) => ORDEN.indexOf(a.rol) - ORDEN.indexOf(b.rol) || a.perfil.nombre.localeCompare(b.perfil.nombre, 'es'));
    },
  });

  // El CEO está en todas las obras sin asignarlo: se muestra aquí aunque no sea miembro.
  const ceos = useQuery({
    queryKey: ['equipo', 'ceos'],
    enabled: !esInvitado,
    queryFn: async () => {
      const { data, error } = await supabase.from('perfiles').select('id, nombre').eq('es_ceo', true).eq('activo', true).order('nombre');
      if (error) throw error;
      const contactos = await contactosDe(data.map((p) => p.id));
      return data.map((p) => ({ ...p, correo: contactos.get(p.id)?.correo ?? '' }));
    },
  });

  if (equipo.isPending) return <Cargando />;
  if (equipo.isError) return <ErrorDeCarga error={equipo.error} reintentar={() => void equipo.refetch()} />;
  // Un invitado solo se ve a sí mismo; los encargados de bodega siguen arriba.
  const miembros = esInvitado ? equipo.data.filter((m) => m.usuario_id === perfil?.id) : equipo.data;
  const direccion = (ceos.data ?? []).filter((c) => !miembros.some((m) => m.usuario_id === c.id));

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

      <Encargados obra={encargadosObra(equipo.data)} bodega={encargadosBodega(equipo.data)} esAdmin={esAdmin} />

      {direccion.length > 0 && (
        <section className="grid gap-2" aria-label="Dirección">
          <ul className="grid gap-2">
            {direccion.map((c) => (
              <li key={c.id} className="tarjeta grid gap-1 p-4">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {esAdmin ? <Link to={`/admin/usuarios/${c.id}`} className="font-semibold hover:underline">{c.nombre}</Link> : <span className="font-semibold">{c.nombre}</span>}
                  <Pill tipo="rango">CEO</Pill>
                  {c.id === perfil?.id && <span className="text-xs text-tenue">(tú)</span>}
                  <span className="w-full truncate text-xs text-tenue">{c.correo}</span>
                </div>
                <p className="text-xs text-tenue">Está en todas las obras, también en las nuevas, y puede todo lo del administrador. No hace falta agregarlo.</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid gap-3">
        <h2 className="font-semibold">{miembros.length} {miembros.length === 1 ? 'persona' : 'personas'}</h2>
        {miembros.length === 0 ? <Vacio titulo="Nadie asignado todavía">{esAdmin ? 'Agrega a la primera persona abajo.' : null}</Vacio> : (
          <ul className="grid gap-2">
            {miembros.map((m) => (
              <TarjetaAsignacion
                key={m.usuario_id}
                id={`m-${m.usuario_id}`}
                editable={esAdmin}
                asignacion={deFila(m)}
                titulo={
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {esAdmin ? <Link to={`/admin/usuarios/${m.usuario_id}`} className="font-semibold hover:underline">{m.perfil.nombre}</Link> : <span className="font-semibold">{m.perfil.nombre}</span>}
                    {rangoGlobal(m.perfil) && <Pill tipo="rango">{rangoGlobal(m.perfil)}</Pill>}
                    {m.rol === 'residente' && <Pill tipo="ok">Encargado de la obra</Pill>}
                    {m.usuario_id === perfil?.id && <span className="text-xs text-tenue">(tú)</span>}
                    {!m.perfil.activo && <Pill tipo="error">Desactivado</Pill>}
                    <span className="w-full truncate text-xs text-tenue">{m.contacto?.correo}{m.contacto?.telefono ? ` · ${m.contacto.telefono}` : ''}</span>
                  </div>
                }
                avisoQuitar={`${m.perfil.nombre} dejará de ver este proyecto. Lo que ya registró se conserva.`}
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

/** Los encargados salen de los roles: el Residente es el encargado de la obra; bodega la llevan bodegueros, residentes y suplentes. */
function Encargados({ obra, bodega, esAdmin }: { obra: string[]; bodega: string[]; esAdmin: boolean }) {
  return (
    <section className="tarjeta grid gap-3 p-4 sm:grid-cols-2">
      <div className="grid content-start gap-1">
        <h2 className="font-semibold">Encargado de la obra</h2>
        <p className="text-sm">{obra.length ? textoBodega(obra) : 'Nadie todavía.'}</p>
        <p className="text-xs text-tenue">Es el Residente del proyecto. El Residente suplente lo cubre cuando hace falta, con los mismos permisos.</p>
      </div>
      <div className="grid content-start gap-1">
        <h2 className="font-semibold">Encargados de bodega</h2>
        <p className="text-sm">{bodega.length ? textoBodega(bodega) : 'Nadie todavía.'}</p>
        <p className="text-xs text-tenue">
          Jefe de bodega, bodegueros, residentes, suplentes y supervisores: registran entradas, salidas y préstamos.
          {esAdmin ? ' Para cambiarlos, cambia el rol de la persona abajo.' : ''}
        </p>
      </div>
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
      const { data, error: err } = await supabase.from('perfiles').select('id, nombre').eq('activo', true).order('nombre');
      if (err) throw err;
      const contactos = await contactosDe(data.map((p) => p.id));
      return data.map((p) => ({ ...p, correo: contactos.get(p.id)?.correo ?? '' }));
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
