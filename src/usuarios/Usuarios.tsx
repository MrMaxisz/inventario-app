import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtFechaHora } from '../lib/formato';
import { useSesion } from '../auth/sesion';
import { BarraSuperior } from '../layout/BarraSuperior';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio, rangoGlobal } from '../ui/Estados';
import { EnlaceParaCompartir } from './EnlaceParaCompartir';
import { adminUsuarios, estadoUsuario, useUsuarios, type EstadoUsuario } from './api';
import { EditorAsignacion, guardarAsignacion, refrescarEquipos } from './EditorAsignacion';
import type { Asignacion } from './permisos';

/** Marco de las pantallas de administración (fuera de un proyecto). */
export function PaginaAdmin({ children }: { children: ReactNode }) {
  const { perfil } = useSesion();
  // Recordatorio al administrador que no activó la verificación en dos pasos.
  const verificacion = useQuery({
    queryKey: ['cuenta', 'verificacion'],
    enabled: !!perfil?.es_admin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('mi_verificacion');
      if (error) throw error;
      return data as { activa: boolean };
    },
  });
  return (
    <div className="min-h-dvh">
      <BarraSuperior />
      <main className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-4 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {perfil?.es_admin && verificacion.data && !verificacion.data.activa && (
          <Aviso tipo="alerta">Activa la verificación en dos pasos para proteger la cuenta de administrador: <Link to="/cuenta" className="font-semibold underline">Mi cuenta</Link>.</Aviso>
        )}
        {perfil?.es_admin ? children : (
          <>
            <Vacio titulo="Solo el administrador">Esta sección es para administrar usuarios.</Vacio>
            <Link to="/" className="boton justify-self-start">Ir a mis proyectos</Link>
          </>
        )}
      </main>
    </div>
  );
}

export function PillEstadoUsuario({ estado }: { estado: EstadoUsuario }) {
  return estado === 'activo' ? <Pill tipo="ok">Activo</Pill> : estado === 'pendiente' ? <Pill tipo="alerta">Invitación pendiente</Pill> : <Pill tipo="error">Desactivado</Pill>;
}

const FILTROS: { valor: EstadoUsuario | 'todos'; nombre: string }[] = [
  { valor: 'activo', nombre: 'Activos' },
  { valor: 'pendiente', nombre: 'Invitación pendiente' },
  { valor: 'desactivado', nombre: 'Desactivados' },
  { valor: 'todos', nombre: 'Todos' },
];

export function Usuarios() {
  const usuarios = useUsuarios();
  const [params, setParams] = useSearchParams();
  const invitando = params.get('invitar') === '1';
  const [filtro, setFiltro] = useState<EstadoUsuario | 'todos'>('activo');
  const [buscar, setBuscar] = useState('');

  const visibles = useMemo(() => {
    const texto = buscar.trim().toLowerCase();
    return (usuarios.data ?? []).filter((u) => (filtro === 'todos' || estadoUsuario(u) === filtro) && (!texto || `${u.nombre} ${u.correo}`.toLowerCase().includes(texto)));
  }, [usuarios.data, filtro, buscar]);
  const cuenta = (f: EstadoUsuario | 'todos') => (usuarios.data ?? []).filter((u) => f === 'todos' || estadoUsuario(u) === f).length;

  return (
    <PaginaAdmin>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1">
          <Link to="/" className="text-sm text-tenue hover:text-tinta">← Mis proyectos</Link>
          <h1 className="text-2xl font-bold">Usuarios</h1>
          <p className="text-sm text-tenue">Invita personas, asígnalas a proyectos y desactívalas cuando ya no deban entrar.</p>
        </div>
        {!invitando && <button className="boton-principal" onClick={() => setParams({ invitar: '1' }, { replace: true })}>＋ Invitar persona</button>}
      </div>

      {invitando && <FormInvitar cerrar={() => setParams({}, { replace: true })} />}

      <div className="flex flex-wrap items-center gap-3">
        <input id="buscar-usuario" className="campo max-w-xs" placeholder="Buscar por nombre o correo…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        <div className="-mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:w-auto sm:px-0" role="group" aria-label="Filtrar por estado">
          {FILTROS.map((f) => (
            <button key={f.valor} className={`chip shrink-0 ${filtro === f.valor ? 'chip-activo' : ''}`} onClick={() => setFiltro(f.valor)}>{f.nombre} ({cuenta(f.valor)})</button>
          ))}
        </div>
      </div>

      {usuarios.isPending ? <Cargando /> : usuarios.isError ? <ErrorDeCarga error={usuarios.error} reintentar={() => void usuarios.refetch()} /> : visibles.length === 0 ? (
        <Vacio titulo="Nadie en esta lista" />
      ) : (
        <ul className="grid gap-2">
          {visibles.map((u) => (
            <li key={u.id}>
              <Link to={`/admin/usuarios/${u.id}`} className="tarjeta flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3 hover:border-tinta">
                <span className="grid min-w-0">
                  <span className="flex flex-wrap items-center gap-2 font-semibold">{u.nombre}{rangoGlobal(u) && <Pill tipo="rango">{rangoGlobal(u)}</Pill>}</span>
                  <span className="truncate text-sm text-tenue">{u.correo}</span>
                </span>
                <span className="grid justify-items-start gap-1 text-xs text-tenue sm:justify-items-end sm:text-right">
                  <PillEstadoUsuario estado={estadoUsuario(u)} />
                  <span>
                    {u.es_admin ? 'Ve todos los proyectos' : u.proyectos === 0 ? 'Sin proyectos' : `${u.proyectos} ${u.proyectos === 1 ? 'proyecto' : 'proyectos'}`}
                    {u.ultimo_ingreso ? ` · entró ${fmtFechaHora(u.ultimo_ingreso)}` : u.invitado_en ? ` · invitado ${fmtFechaHora(u.invitado_en)}` : ''}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </PaginaAdmin>
  );
}

function FormInvitar({ cerrar }: { cerrar: () => void }) {
  const qc = useQueryClient();
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [proyectoId, setProyectoId] = useState('');
  const [asignacion, setAsignacion] = useState<Asignacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<{ correo: string; id: string; nombre: string; enlace?: string; aviso?: string } | null>(null);
  // Por defecto, enlace para mandar por WhatsApp o Teams: el correo incluido de Supabase no llega a todos.
  const [modo, setModo] = useState<'enlace' | 'correo'>('enlace');
  const [enviando, setEnviando] = useState(false);

  const proyectos = useQuery({
    queryKey: ['asignaciones', 'proyectos-activos'],
    queryFn: async () => {
      const { data, error: err } = await supabase.from('proyectos').select('id, codigo, nombre').eq('estado', 'activo').order('codigo');
      if (err) throw err;
      return data;
    },
  });

  async function invitar(e: FormEvent) {
    e.preventDefault();
    if (proyectoId && !asignacion) return setError('Elige el rol que tendrá en el proyecto.');
    setEnviando(true);
    setError(null);
    try {
      const { id, enlace } = await adminUsuarios<{ id: string; enlace?: string }>({ accion: 'invitar', correo, nombre, modo });
      let aviso: string | undefined;
      if (proyectoId && asignacion) {
        // La cuenta ya existe aunque esto falle: se avisa para asignarla desde su ficha.
        try { await guardarAsignacion(proyectoId, id, asignacion); } catch (err) { aviso = `No se pudo asignar al proyecto: ${mensajeDeError(err)}. Hazlo desde su ficha.`; }
      }
      await refrescarEquipos(qc);
      setListo({ correo: correo.trim().toLowerCase(), id, nombre: nombre.trim(), enlace, aviso });
    } catch (err) {
      setError(err instanceof Error ? err.message : mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  }

  if (listo) {
    return (
      <section className="tarjeta grid gap-3 p-4">
        {listo.enlace ? (
          <>
            <Aviso tipo="ok">Se creó la cuenta de <b>{listo.correo}</b>. No se envió correo: mándale este enlace para que cree su contraseña.</Aviso>
            <EnlaceParaCompartir enlace={listo.enlace} nombre={listo.nombre} tipo="invitacion" />
          </>
        ) : (
          <Aviso tipo="ok">Se envió la invitación a <b>{listo.correo}</b>. Con el enlace del correo crea su contraseña y entra. Si no le llega, en su ficha usa «Obtener enlace de invitación».</Aviso>
        )}
        {listo.aviso && <Aviso tipo="alerta">{listo.aviso}</Aviso>}
        <div className="flex flex-wrap gap-2">
          <Link to={`/admin/usuarios/${listo.id}`} className="boton">Ver su ficha</Link>
          <button className="boton" onClick={() => { setListo(null); setNombre(''); setCorreo(''); setProyectoId(''); setAsignacion(null); }}>Invitar a otra persona</button>
          <button className="boton" onClick={cerrar}>Listo</button>
        </div>
      </section>
    );
  }

  return (
    <form className="tarjeta grid gap-4 p-4" onSubmit={invitar}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold">Invitar persona</h2>
        <button type="button" className="text-sm text-tenue hover:text-tinta" onClick={cerrar}>Cerrar</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="etiqueta">Nombre completo</span>
          <input id="invitar-nombre" className="campo" required autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Correo</span>
          <input id="invitar-correo" className="campo" type="email" required autoComplete="off" inputMode="email" value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </label>
      </div>
      <label className="grid gap-1">
        <span className="etiqueta">Asignar a un proyecto (opcional)</span>
        <select id="invitar-proyecto" className="campo" value={proyectoId} onChange={(e) => { setProyectoId(e.target.value); if (!e.target.value) setAsignacion(null); }}>
          <option value="">Ahora no</option>
          {(proyectos.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.nombre}</option>)}
        </select>
      </label>
      {proyectoId && <EditorAsignacion id="invitar" valor={asignacion} cambiar={setAsignacion} />}
      <fieldset className="grid gap-1.5">
        <legend className="etiqueta mb-1">Cómo le llega la invitación</legend>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="invitar-modo" className="mt-1" checked={modo === 'enlace'} onChange={() => setModo('enlace')} />
          <span><b>Te doy un enlace</b> y tú se lo mandas por WhatsApp, Teams u otro medio.</span>
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="radio" name="invitar-modo" className="mt-1" checked={modo === 'correo'} onChange={() => setModo('correo')} />
          <span><b>Por correo.</b> Solo si el correo de la app ya está configurado; si no, puede no llegar.</span>
        </label>
      </fieldset>
      <p className="text-xs text-tenue">Con el enlace crea su contraseña. Mientras no tenga un proyecto asignado, entra pero no ve nada.</p>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div><button className="boton-principal" type="submit" disabled={enviando}>{enviando ? 'Creando…' : modo === 'enlace' ? 'Crear cuenta y obtener enlace' : 'Enviar invitación'}</button></div>
    </form>
  );
}
