import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtFechaHora } from '../lib/formato';
import { useSesion } from '../auth/sesion';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio, rangoGlobal } from '../ui/Estados';
import { EnlaceParaCompartir } from './EnlaceParaCompartir';
import { adminUsuarios, estadoUsuario, useUsuarios, type Usuario } from './api';
import { EditorAsignacion, TarjetaAsignacion, guardarAsignacion, quitarAsignacion, refrescarEquipos } from './EditorAsignacion';
import { deFila, type Asignacion } from './permisos';
import { PaginaAdmin, PillEstadoUsuario } from './Usuarios';

export function DetalleUsuario() {
  const { usuarioId } = useParams();
  const { perfil } = useSesion();
  const usuarios = useUsuarios(!!perfil?.es_admin);
  const u = usuarios.data?.find((x) => x.id === usuarioId);

  return (
    <PaginaAdmin>
      <Link to="/admin/usuarios" className="text-sm text-tenue hover:text-tinta">← Usuarios</Link>
      {usuarios.isPending ? <Cargando /> : usuarios.isError ? <ErrorDeCarga error={usuarios.error} reintentar={() => void usuarios.refetch()} /> : !u ? (
        <Vacio titulo="Este usuario no existe" />
      ) : (
        <>
          <Encabezado u={u} esYo={u.id === perfil?.id} />
          <Proyectos u={u} />
        </>
      )}
    </PaginaAdmin>
  );
}

function Encabezado({ u, esYo }: { u: Usuario; esYo: boolean }) {
  const qc = useQueryClient();
  const estado = estadoUsuario(u);
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(u.nombre);
  const [telefono, setTelefono] = useState(u.telefono ?? '');
  const [confirmar, setConfirmar] = useState<'desactivar' | 'admin' | 'ceo' | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error' | 'alerta'; texto: string } | null>(null);
  const [enlace, setEnlace] = useState<{ enlace: string; tipo: 'invitacion' | 'restablecer' } | null>(null);

  async function correr(nombreAccion: string, fn: () => Promise<string | void>) {
    setOcupado(nombreAccion);
    setMensaje(null);
    try {
      const texto = await fn();
      await Promise.all([refrescarEquipos(qc), qc.invalidateQueries({ queryKey: ['perfil'] })]);
      setConfirmar(null);
      if (texto) setMensaje({ tipo: 'ok', texto });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e instanceof Error && !('code' in e) ? e.message : mensajeDeError(e) });
    } finally {
      setOcupado(null);
    }
  }

  const actualizar = async (cambios: { p_nombre?: string; p_telefono?: string; p_es_admin?: boolean }) => {
    const { error } = await supabase.rpc('admin_actualizar_usuario', { p_usuario: u.id, ...cambios });
    if (error) throw error;
  };

  async function guardarDatos(e: FormEvent) {
    e.preventDefault();
    await correr('datos', async () => {
      await actualizar({ p_nombre: nombre, p_telefono: telefono.trim() });
      setEditando(false);
      return 'Datos guardados.';
    });
  }

  const cambiarActivo = (activo: boolean) => correr(activo ? 'reactivar' : 'desactivar', async () => {
    const r = await adminUsuarios<{ aviso?: string }>({ accion: activo ? 'reactivar' : 'desactivar', usuario_id: u.id });
    if (r.aviso) throw new Error(r.aviso);
    return activo ? `${u.nombre} puede volver a entrar. Conserva sus proyectos.` : `${u.nombre} ya no puede ver datos ni entrar, aunque tenga la app abierta.`;
  });

  const obtenerEnlace = () => correr('obtener', async () => {
    setEnlace(null);
    const r = await adminUsuarios<{ enlace: string; tipo: 'invitacion' | 'restablecer' }>({ accion: 'generar_enlace', usuario_id: u.id });
    setEnlace(r);
  });

  const enviarEnlace = () => correr('enlace', async () => {
    const r = await adminUsuarios<{ enviado: string; correo: string }>({ accion: 'enviar_enlace', usuario_id: u.id });
    return r.enviado === 'invitacion' ? `Se reenvió la invitación a ${r.correo}.` : `Se envió a ${r.correo} un enlace para crear una contraseña nueva.`;
  });

  return (
    <section className="tarjeta grid gap-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">{u.nombre}{esYo && <span className="text-base font-normal text-tenue">(tú)</span>}</h1>
          <p className="truncate text-tenue">{u.correo}{u.telefono ? ` · ${u.telefono}` : ''}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-tenue">
            <PillEstadoUsuario estado={estado} />
            {rangoGlobal(u) && <Pill tipo="rango">{rangoGlobal(u)}</Pill>}
            <span>{u.ultimo_ingreso ? `Último ingreso: ${fmtFechaHora(u.ultimo_ingreso)}` : u.invitado_en ? `Invitado el ${fmtFechaHora(u.invitado_en)}; aún no entra` : 'Aún no entra'}</span>
          </div>
        </div>
        {!editando && <button className="boton px-3 py-1 text-sm" onClick={() => { setNombre(u.nombre); setTelefono(u.telefono ?? ''); setEditando(true); }}>Editar datos</button>}
      </div>

      {editando && (
        <form className="grid gap-3 border-t border-linea pt-3 sm:grid-cols-2" onSubmit={guardarDatos}>
          <label className="grid gap-1">
            <span className="etiqueta">Nombre completo</span>
            <input id="usuario-nombre" className="campo" required value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Teléfono (opcional)</span>
            <input id="usuario-telefono" className="campo" type="tel" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button className="boton-principal" type="submit" disabled={!!ocupado}>{ocupado === 'datos' ? 'Guardando…' : 'Guardar'}</button>
            <button className="boton" type="button" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
          <p className="text-xs text-tenue sm:col-span-2">El correo no se cambia aquí: es con el que entra.</p>
        </form>
      )}

      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      {enlace && <EnlaceParaCompartir enlace={enlace.enlace} nombre={u.nombre} tipo={enlace.tipo} />}

      {esYo ? (
        <p className="border-t border-linea pt-3 text-sm text-tenue">Es tu propia cuenta: no puedes desactivarte ni quitarte el rol de administrador.</p>
      ) : (
        <div className="grid gap-3 border-t border-linea pt-3">
          {confirmar === 'desactivar' ? (
            <div className="grid gap-2 rounded-md bg-error-fondo p-3">
              <p className="text-sm text-error"><b>{u.nombre}</b> dejará de ver datos al instante, también en el teléfono si tiene la app abierta, y no podrá volver a entrar. Lo que registró se conserva. Puedes reactivarlo después.</p>
              <div className="flex flex-wrap gap-2">
                <button className="boton border-error text-error" disabled={!!ocupado} onClick={() => void cambiarActivo(false)}>{ocupado === 'desactivar' ? 'Desactivando…' : 'Sí, desactivar'}</button>
                <button className="boton" onClick={() => setConfirmar(null)}>Cancelar</button>
              </div>
            </div>
          ) : confirmar === 'ceo' ? (
            <div className="grid gap-2 rounded-md bg-alerta-fondo p-3">
              <p className="text-sm text-alerta">
                {u.es_ceo
                  ? <>¿Quitar a <b>{u.nombre}</b> la etiqueta de CEO? Sigue siendo administrador.</>
                  : <>¿Hacer CEO a <b>{u.nombre}</b>? Es un administrador: verá todas las obras con sus costos y podrá administrar usuarios y equipos. A la par de su nombre dirá «CEO».</>}
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="boton" disabled={!!ocupado} onClick={() => void correr('ceo', async () => {
                  const { error: err } = await supabase.rpc('admin_marcar_ceo', { p_usuario: u.id, p_es_ceo: !u.es_ceo });
                  if (err) throw err;
                  return u.es_ceo ? 'Ya no es CEO; sigue como administrador.' : 'Ahora es CEO.';
                })}>{ocupado === 'ceo' ? 'Guardando…' : u.es_ceo ? 'Sí, quitar CEO' : 'Sí, hacer CEO'}</button>
                <button className="boton" onClick={() => setConfirmar(null)}>Cancelar</button>
              </div>
            </div>
          ) : confirmar === 'admin' ? (
            <div className="grid gap-2 rounded-md bg-alerta-fondo p-3">
              <p className="text-sm text-alerta">
                {u.es_admin
                  ? <>¿Quitar a <b>{u.nombre}</b> el rol de administrador{u.es_ceo ? ' (también deja de ser CEO)' : ''}? Solo verá los proyectos donde está asignado, con su rol en cada uno.</>
                  : <>¿Hacer administrador a <b>{u.nombre}</b>? Verá todos los proyectos con sus costos y podrá administrar usuarios y equipos.</>}
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="boton" disabled={!!ocupado} onClick={() => void correr('admin', async () => { await actualizar({ p_es_admin: !u.es_admin }); return u.es_admin ? 'Ya no es administrador.' : 'Ahora es administrador.'; })}>{ocupado === 'admin' ? 'Guardando…' : u.es_admin ? 'Sí, quitar' : 'Sí, hacer administrador'}</button>
                <button className="boton" onClick={() => setConfirmar(null)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {u.activo && (
                <button className="boton" disabled={!!ocupado} onClick={() => void obtenerEnlace()}>
                  {ocupado === 'obtener' ? 'Generando…' : estado === 'pendiente' ? 'Obtener enlace de invitación' : 'Obtener enlace para cambiar contraseña'}
                </button>
              )}
              {u.activo && (
                <button className="boton" disabled={!!ocupado} onClick={() => void enviarEnlace()}>
                  {ocupado === 'enlace' ? 'Enviando…' : estado === 'pendiente' ? 'Reenviar invitación por correo' : 'Enviar enlace por correo'}
                </button>
              )}
              {u.activo
                ? <button className="boton border-error text-error" onClick={() => setConfirmar('desactivar')}>Desactivar</button>
                : <button className="boton-principal" disabled={!!ocupado} onClick={() => void cambiarActivo(true)}>{ocupado === 'reactivar' ? 'Reactivando…' : 'Reactivar'}</button>}
              {u.activo && <button className="boton" onClick={() => setConfirmar('admin')}>{u.es_admin ? 'Quitar administrador' : 'Hacer administrador'}</button>}
              {u.activo && <button className="boton" onClick={() => setConfirmar('ceo')}>{u.es_ceo ? 'Quitar CEO' : 'Hacer CEO'}</button>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Proyectos({ u }: { u: Usuario }) {
  const qc = useQueryClient();
  const asignaciones = useQuery({
    queryKey: ['asignaciones', u.id],
    queryFn: async () => {
      const [mias, todos] = await Promise.all([
        supabase.from('proyecto_miembros').select('*, proyecto:proyectos!proyecto_miembros_proyecto_id_fkey(id, codigo, nombre, estado)').eq('usuario_id', u.id),
        supabase.from('proyectos').select('id, codigo, nombre, estado').order('estado').order('codigo'),
      ]);
      if (mias.error) throw mias.error;
      if (todos.error) throw todos.error;
      const lista = [...mias.data].sort((a, b) => a.proyecto.estado.localeCompare(b.proyecto.estado) || a.proyecto.codigo.localeCompare(b.proyecto.codigo));
      return { mias: lista, todos: todos.data };
    },
  });

  if (asignaciones.isPending) return <Cargando />;
  if (asignaciones.isError) return <ErrorDeCarga error={asignaciones.error} reintentar={() => void asignaciones.refetch()} />;
  const { mias, todos } = asignaciones.data;
  const libres = todos.filter((p) => !mias.some((m) => m.proyecto_id === p.id));

  return (
    <section className="grid gap-3">
      <div className="grid gap-1">
        <h2 className="text-lg font-semibold">Proyectos</h2>
        {u.es_admin && <p className="text-sm text-tenue">Como administrador ve todos los proyectos. Asignarle un rol solo hace falta si también trabaja en uno (por ejemplo, como Compras).</p>}
        {!u.activo && <p className="text-sm text-tenue">Está desactivado: no ve estos proyectos hasta que lo reactives.</p>}
      </div>
      {mias.length === 0 ? <Vacio titulo="No está asignado a ningún proyecto">{u.es_admin ? null : 'Mientras no tenga un proyecto, entra pero no ve nada.'}</Vacio> : (
        <ul className="grid gap-2">
          {mias.map((m) => (
            <TarjetaAsignacion
              key={m.proyecto_id}
              id={`p-${m.proyecto_id}`}
              editable
              asignacion={deFila(m)}
              titulo={
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/p/${m.proyecto_id}/equipo`} className="font-semibold hover:underline"><span className="font-mono text-xs text-tenue">{m.proyecto.codigo}</span> {m.proyecto.nombre}</Link>
                  {m.proyecto.estado === 'archivado' && <Pill>Archivado</Pill>}
                </div>
              }
              avisoQuitar={`Dejará de ver ${m.proyecto.codigo}. Lo que ya registró se conserva.`}
              guardar={async (a) => { await guardarAsignacion(m.proyecto_id, u.id, a); await refrescarEquipos(qc); }}
              quitar={async () => { await quitarAsignacion(m.proyecto_id, u.id); await refrescarEquipos(qc); }}
            />
          ))}
        </ul>
      )}
      {libres.length > 0 && <AsignarProyecto usuarioId={u.id} libres={libres} primero={mias.length === 0} />}
    </section>
  );
}

function AsignarProyecto({ usuarioId, libres, primero }: { usuarioId: string; libres: { id: string; codigo: string; nombre: string; estado: string }[]; primero: boolean }) {
  const qc = useQueryClient();
  const [proyectoId, setProyectoId] = useState('');
  const [asignacion, setAsignacion] = useState<Asignacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function asignar(e: FormEvent) {
    e.preventDefault();
    if (!proyectoId || !asignacion) return;
    setGuardando(true);
    setError(null);
    try {
      await guardarAsignacion(proyectoId, usuarioId, asignacion);
      await refrescarEquipos(qc);
      setProyectoId('');
      setAsignacion(null);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form className="tarjeta grid gap-3 p-4" onSubmit={asignar}>
      <h3 className="font-semibold">{primero ? 'Asignar a un proyecto' : 'Asignar a otro proyecto'}</h3>
      <select id="asignar-proyecto" className="campo" value={proyectoId} onChange={(e) => { setProyectoId(e.target.value); if (!e.target.value) setAsignacion(null); }}>
        <option value="">Elige un proyecto…</option>
        {libres.map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.nombre}{p.estado === 'archivado' ? ' (archivado)' : ''}</option>)}
      </select>
      {proyectoId && <EditorAsignacion id="asignar" valor={asignacion} cambiar={setAsignacion} />}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div><button className="boton-principal" type="submit" disabled={guardando || !proyectoId || !asignacion}>{guardando ? 'Asignando…' : 'Asignar'}</button></div>
    </form>
  );
}
