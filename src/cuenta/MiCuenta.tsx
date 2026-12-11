import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { contrasenaCorrecta, supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtFecha, nombreRol } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { useSesion } from '../auth/sesion';
import { BarraSuperior } from '../layout/BarraSuperior';
import { Aviso, Cargando, Pill } from '../ui/Estados';

const MINIMO = 8;

type Verificacion = { activa: boolean; sesion_verificada: boolean; activa_desde: string | null };

function useVerificacion() {
  return useQuery({
    queryKey: ['cuenta', 'verificacion'],
    queryFn: async (): Promise<Verificacion> => {
      const { data, error } = await supabase.rpc('mi_verificacion');
      if (error) throw error;
      return data as Verificacion;
    },
  });
}

function useMisProyectos(usuarioId: string | undefined) {
  return useQuery({
    queryKey: ['cuenta', 'proyectos', usuarioId],
    enabled: !!usuarioId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('proyecto_miembros')
        .select('rol, ver_costos, compras_urgentes, ajustes, aprobar_requisiciones, exportar, proyecto:proyectos!proyecto_miembros_proyecto_id_fkey(id, codigo, nombre, estado)')
        .eq('usuario_id', usuarioId!);
      if (error) throw error;
      return data.filter((m) => m.proyecto).sort((a, b) => a.proyecto!.codigo.localeCompare(b.proyecto!.codigo, 'es'));
    },
  });
}

export function MiCuenta() {
  const { perfil, esInvitado } = useSesion();
  return (
    <div className="min-h-dvh">
      <BarraSuperior />
      <main className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-5 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="grid gap-1">
          <Link to="/" className="text-sm text-tenue hover:text-tinta">← Mis proyectos</Link>
          <h1 className="text-2xl font-bold">Mi cuenta</h1>
          <p className="text-sm text-tenue">{esInvitado ? 'Invitado' : perfil?.correo}{perfil?.es_admin && <> · <Pill>Administrador</Pill></>}</p>
        </div>
        {perfil && esInvitado ? (
          <>
            <Aviso tipo="info">Entraste como invitado: puedes recorrer la app y consultar todo, pero no registrar ni cambiar datos. Al salir, esta sesión de invitado se pierde.</Aviso>
            <Proyectos />
          </>
        ) : perfil ? (
          <>
            <Datos />
            <Verificacion2Pasos />
            <Contrasena />
            <Proyectos />
            <Sesiones />
          </>
        ) : <Cargando />}
      </main>
    </div>
  );
}

function Seccion({ titulo, children, detalle }: { titulo: string; detalle?: string; children: ReactNode }) {
  return (
    <section className="tarjeta grid gap-3 p-4">
      <div className="grid gap-0.5">
        <h2 className="font-semibold">{titulo}</h2>
        {detalle && <p className="text-sm text-tenue">{detalle}</p>}
      </div>
      {children}
    </section>
  );
}

// -----------------------------------------------------------------------------
// Nombre y teléfono
// -----------------------------------------------------------------------------
function Datos() {
  const { perfil } = useSesion();
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const [nombre, setNombre] = useState(perfil?.nombre ?? '');
  const [telefono, setTelefono] = useState(perfil?.telefono ?? '');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const cambio = nombre.trim() !== (perfil?.nombre ?? '') || telefono.trim() !== (perfil?.telefono ?? '');

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setError('Escribe tu nombre.');
    setError(null);
    setAviso(null);
    setGuardando(true);
    const { error: err } = await supabase.from('perfiles').update({ nombre, telefono }).eq('id', perfil!.id).select('id').single();
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await qc.invalidateQueries({ queryKey: ['perfil'] });
    setAviso('Datos guardados. Así te ven los demás en los registros y en el equipo.');
  }

  return (
    <Seccion titulo="Tus datos" detalle="El correo lo cambia el administrador.">
      <form className="grid gap-3" onSubmit={guardar}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">
            <span className="etiqueta">Nombre</span>
            <input id="cuenta-nombre" className="campo" autoComplete="name" maxLength={120} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Teléfono (opcional)</span>
            <input id="cuenta-telefono" className="campo" type="tel" inputMode="tel" autoComplete="tel" maxLength={30} value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          </label>
        </div>
        {error && <Aviso tipo="error">{error}</Aviso>}
        {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
        <div><button className="boton-principal" type="submit" disabled={guardando || !cambio || !enLinea}>{guardando ? 'Guardando…' : 'Guardar'}</button></div>
      </form>
    </Seccion>
  );
}

// -----------------------------------------------------------------------------
// Verificación en dos pasos (app autenticadora)
// -----------------------------------------------------------------------------
type Inscripcion = { factorId: string; qr: string; secreto: string };

export function Verificacion2Pasos() {
  const { perfil } = useSesion();
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const estado = useVerificacion();
  const [inscripcion, setInscripcion] = useState<Inscripcion | null>(null);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // Si la persona deja la pantalla a medias, se borra el registro sin verificar.
  const pendiente = useRef<string | null>(null);
  useEffect(() => () => {
    if (pendiente.current) void supabase.auth.mfa.unenroll({ factorId: pendiente.current });
  }, []);

  async function refrescar() {
    await Promise.all([qc.invalidateQueries({ queryKey: ['cuenta', 'verificacion'] }), qc.invalidateQueries()]);
  }

  async function empezar() {
    setError(null);
    setAviso(null);
    setOcupado(true);
    try {
      // Restos de intentos anteriores sin terminar.
      const { data: lista } = await supabase.auth.mfa.listFactors();
      for (const f of lista?.all ?? []) {
        if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error: err } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `App autenticadora ${new Date().toISOString().slice(0, 16)}` });
      if (err) throw err;
      pendiente.current = data.id;
      setInscripcion({ factorId: data.id, qr: data.totp.qr_code, secreto: data.totp.secret });
      setCodigo('');
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar(e: FormEvent) {
    e.preventDefault();
    if (!inscripcion) return;
    if (!/^\d{6}$/.test(codigo.trim())) return setError('Escribe los 6 dígitos que muestra la app.');
    setError(null);
    setOcupado(true);
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: inscripcion.factorId, code: codigo.trim() });
    setOcupado(false);
    if (err) return setError('El código no es válido o ya venció. Escribe el código que aparece ahora en la app.');
    pendiente.current = null;
    setInscripcion(null);
    await refrescar();
    setAviso('Verificación en dos pasos activada. Desde ahora, al entrar se te pedirá el código de la app.');
  }

  async function cancelarInscripcion() {
    if (inscripcion) await supabase.auth.mfa.unenroll({ factorId: inscripcion.factorId });
    pendiente.current = null;
    setInscripcion(null);
    setError(null);
  }

  async function desactivar() {
    if (!window.confirm('¿Desactivar la verificación en dos pasos? Tu cuenta quedará protegida solo con la contraseña.')) return;
    setError(null);
    setAviso(null);
    setOcupado(true);
    try {
      const { data: lista, error: errL } = await supabase.auth.mfa.listFactors();
      if (errL) throw errL;
      for (const f of lista.totp) {
        const { error: err } = await supabase.auth.mfa.unenroll({ factorId: f.id });
        if (err) throw err;
      }
      await supabase.auth.refreshSession();
      await refrescar();
      setAviso('Verificación en dos pasos desactivada.');
    } catch (err) {
      setError(mensajeDeError(err).includes('AAL2') ? 'Para desactivarla, sal y vuelve a entrar con el código de tu app.' : mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  const v = estado.data;
  return (
    <Seccion titulo="Verificación en dos pasos"
      detalle="Además de la contraseña, al entrar se pide un código de 6 dígitos de una app autenticadora del celular (por ejemplo Google Authenticator o Microsoft Authenticator). Si alguien averigua tu contraseña, igual no puede entrar.">
      {estado.isPending ? <Cargando /> : estado.isError ? <Aviso tipo="error">{mensajeDeError(estado.error)}</Aviso> : v!.activa ? (
        <div className="grid gap-3">
          <p><Pill tipo="ok">Activa</Pill> {v!.activa_desde && <span className="text-sm text-tenue">desde el {fmtFecha(v!.activa_desde)}</span>}</p>
          {perfil?.es_admin
            ? <p className="text-sm text-tenue">Como eres administrador, la verificación en dos pasos es obligatoria y no se puede desactivar. Si cambias de celular, actívala en el nuevo antes de borrar la app del anterior.</p>
            : <div><button type="button" className="boton" disabled={ocupado || !enLinea} onClick={() => void desactivar()}>{ocupado ? 'Desactivando…' : 'Desactivar'}</button></div>}
        </div>
      ) : inscripcion ? (
        <form className="grid gap-3" onSubmit={confirmar}>
          <ol className="grid list-decimal gap-1 pl-5 text-sm">
            <li>Abre tu app autenticadora y elige agregar una cuenta.</li>
            <li>Escanea este código con la app. Si no puedes escanear, escribe la clave que está debajo.</li>
            <li>Escribe aquí el código de 6 dígitos que aparece en la app.</li>
          </ol>
          <img src={inscripcion.qr} alt="Código para la app autenticadora" className="h-44 w-44 rounded-md border border-linea bg-white p-2" />
          <p className="text-sm">Clave: <code className="select-all break-all rounded bg-suave px-1.5 py-0.5 font-mono">{inscripcion.secreto}</code></p>
          <label className="grid gap-1 sm:max-w-xs">
            <span className="etiqueta">Código de 6 dígitos</span>
            <input id="cuenta-codigo" className="campo num tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </label>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <div className="flex flex-wrap gap-2">
            <button className="boton-principal" type="submit" disabled={ocupado || !enLinea}>{ocupado ? 'Verificando…' : 'Activar'}</button>
            <button type="button" className="boton" onClick={() => void cancelarInscripcion()}>Cancelar</button>
          </div>
        </form>
      ) : (
        <div className="grid gap-3">
          <p><Pill tipo={perfil?.es_admin ? 'alerta' : 'neutro'}>Desactivada</Pill></p>
          {perfil?.es_admin && <Aviso tipo="alerta">Eres administrador: tus permisos de administrador solo funcionan con la verificación en dos pasos activa y en una sesión verificada con el código.</Aviso>}
          <div><button type="button" className="boton-principal" disabled={ocupado || !enLinea} onClick={() => void empezar()}>{ocupado ? 'Preparando…' : 'Activar verificación en dos pasos'}</button></div>
        </div>
      )}
      {!inscripcion && error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
    </Seccion>
  );
}

// -----------------------------------------------------------------------------
// Contraseña
// -----------------------------------------------------------------------------
function Contrasena() {
  const { perfil } = useSesion();
  const enLinea = useEnLinea();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    if (!actual) return setError('Escribe tu contraseña actual.');
    if (nueva.length < MINIMO) return setError(`La contraseña nueva debe tener al menos ${MINIMO} caracteres.`);
    if (nueva !== repetida) return setError('Las dos contraseñas nuevas no coinciden.');
    if (nueva === actual) return setError('La contraseña nueva debe ser distinta de la actual.');
    setError(null);
    setGuardando(true);
    try {
      if (!(await contrasenaCorrecta(perfil!.correo, actual))) {
        setError('La contraseña actual no es correcta.');
        return;
      }
      const { error: err } = await supabase.auth.updateUser({ password: nueva, current_password: actual });
      if (err) throw err;
      setActual('');
      setNueva('');
      setRepetida('');
      setAviso('Contraseña cambiada. Úsala la próxima vez que entres.');
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Seccion titulo="Contraseña" detalle={`Al menos ${MINIMO} caracteres. No uses la misma de tu correo u otras cuentas.`}>
      <form className="grid gap-3" onSubmit={guardar}>
        {/* Para los gestores de contraseñas: a qué cuenta pertenece. */}
        <input type="email" autoComplete="username" value={perfil?.correo ?? ''} readOnly hidden />
        <label className="grid gap-1 sm:max-w-sm">
          <span className="etiqueta">Contraseña actual</span>
          <input id="cuenta-actual" className="campo" type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">
            <span className="etiqueta">Contraseña nueva</span>
            <input id="cuenta-nueva" className="campo" type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Repite la contraseña nueva</span>
            <input id="cuenta-repetida" className="campo" type="password" autoComplete="new-password" value={repetida} onChange={(e) => setRepetida(e.target.value)} />
          </label>
        </div>
        {error && <Aviso tipo="error">{error}</Aviso>}
        {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
        <div><button className="boton-principal" type="submit" disabled={guardando || !enLinea}>{guardando ? 'Cambiando…' : 'Cambiar contraseña'}</button></div>
      </form>
    </Seccion>
  );
}

// -----------------------------------------------------------------------------
// Proyectos y sesiones
// -----------------------------------------------------------------------------
const PERMISOS: [string, string][] = [
  ['ver_costos', 'ver costos'], ['compras_urgentes', 'compras urgentes'], ['ajustes', 'ajustes'],
  ['aprobar_requisiciones', 'aprobar requisiciones'], ['exportar', 'exportar'],
];

function Proyectos() {
  const { perfil } = useSesion();
  const proyectos = useMisProyectos(perfil?.id);
  return (
    <Seccion titulo="Tus proyectos" detalle="Tu rol y permisos en cada proyecto. Los asigna el administrador.">
      {proyectos.isPending ? <Cargando /> : proyectos.isError ? <Aviso tipo="error">{mensajeDeError(proyectos.error)}</Aviso> : proyectos.data.length === 0 ? (
        <p className="text-sm text-tenue">{perfil?.es_admin ? 'Como administrador ves todos los proyectos, aunque no estés en su equipo.' : 'Todavía no estás en ningún proyecto.'}</p>
      ) : (
        <ul className="divide-y divide-linea">
          {proyectos.data.map((m) => {
            const permisos = PERMISOS.filter(([k]) => (m as Record<string, unknown>)[k]).map(([, n]) => n);
            return (
              <li key={m.proyecto!.id} className="grid gap-0.5 py-2">
                <span className="flex flex-wrap items-center gap-2">
                  <Link to={`/p/${m.proyecto!.id}/inicio`} className="font-medium hover:underline">{m.proyecto!.codigo} · {m.proyecto!.nombre}</Link>
                  {m.proyecto!.estado === 'archivado' && <Pill>Archivado</Pill>}
                </span>
                <span className="text-sm text-tenue">{nombreRol(m.rol)}{permisos.length > 0 && ` · ${permisos.join(', ')}`}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Seccion>
  );
}

function Sesiones() {
  const enLinea = useEnLinea();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function salirDeTodo() {
    if (!window.confirm('¿Cerrar la sesión en todos tus dispositivos? Tendrás que volver a entrar también aquí.')) return;
    setOcupado(true);
    const { error: err } = await supabase.auth.signOut({ scope: 'global' });
    setOcupado(false);
    if (err) setError(mensajeDeError(err));
  }

  return (
    <Seccion titulo="Dispositivos" detalle="Si perdiste el celular o entraste en una computadora ajena, cierra la sesión en todos lados.">
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div><button type="button" className="boton" disabled={ocupado || !enLinea} onClick={() => void salirDeTodo()}>{ocupado ? 'Cerrando…' : 'Cerrar sesión en todos los dispositivos'}</button></div>
    </Seccion>
  );
}
