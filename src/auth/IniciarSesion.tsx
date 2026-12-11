import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { useSesion } from './sesion';
import { urlRestablecer } from '../escritorio/escritorio';
import { Aviso } from '../ui/Estados';
import { Logo } from '../ui/Logo';

type Paso = 'credenciales' | 'olvido';

/** Demo pública: muestra el aviso de datos ficticios y el botón «Entrar como invitado». */
const ES_DEMO = import.meta.env.VITE_DEMO === 'true';

export function IniciarSesion() {
  const { sesion, cargando, entrarComoInvitado } = useSesion();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const destino = (ubicacion.state as { desde?: string } | null)?.desde ?? '/';

  const [paso, setPaso] = useState<Paso>('credenciales');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [entrandoInvitado, setEntrandoInvitado] = useState(false);
  const [verClave, setVerClave] = useState(false);

  if (!cargando && sesion) return <Navigate to={destino} replace />;

  async function ingresar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: correo.trim(), password: clave });
    if (err) {
      setEnviando(false);
      setError(mensajeDeError(err));
      return;
    }
    // Si la persona activó la verificación en dos pasos, RequiereSesion pide el código antes de entrar.
    setEnviando(false);
    navegar(destino, { replace: true });
  }

  async function ingresarComoInvitado() {
    setError(null);
    setEnviando(true);
    setEntrandoInvitado(true);
    try {
      await entrarComoInvitado();
      navegar('/', { replace: true });
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
      setEntrandoInvitado(false);
    }
  }

  async function enviarEnlace(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(correo.trim(), {
      redirectTo: urlRestablecer(),
    });
    setEnviando(false);
    if (err) {
      setError(mensajeDeError(err));
      return;
    }
    setInfo('Si el correo está registrado, te llegará un enlace para crear una contraseña nueva.');
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="grid w-full max-w-sm gap-6">
        <div className="grid justify-items-center gap-2 text-center">
          <Logo className="h-14 w-14" />
          <h1 className="text-xl font-bold">Inventario por proyecto</h1>
          <p className="text-sm text-tenue">Control de materiales, herramientas y costos por proyecto.</p>
          {ES_DEMO && <p className="rounded-full bg-alerta-fondo px-3 py-1 text-xs font-semibold text-alerta">Entorno de demostración · datos ficticios</p>}
        </div>

        {paso === 'credenciales' && (
          <form className="tarjeta grid gap-4 p-5" onSubmit={ingresar}>
            <h2 className="font-semibold">Ingresa con tu cuenta</h2>
            <label className="grid gap-1">
              <span className="etiqueta">Correo</span>
              <input id="correo" className="campo" type="email" inputMode="email" autoComplete="username" autoFocus required value={correo} onChange={(e) => setCorreo(e.target.value)} />
            </label>
            <div className="grid gap-1">
              <label htmlFor="clave" className="etiqueta">Contraseña</label>
              <div className="relative">
                <input id="clave" className="campo w-full pr-20" type={verClave ? 'text' : 'password'} autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
                <button type="button" className="absolute inset-y-0 right-0 px-3 text-sm font-medium text-tenue hover:text-tinta" aria-pressed={verClave} aria-controls="clave" onClick={() => setVerClave((v) => !v)}>
                  {verClave ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </div>
            {error && <Aviso tipo="error">{error}</Aviso>}
            <button className="boton-principal" type="submit" disabled={enviando}>{enviando && !entrandoInvitado ? 'Ingresando…' : 'Ingresar'}</button>
            <button type="button" className="text-sm text-tenue underline-offset-2 hover:underline" onClick={() => { setPaso('olvido'); setError(null); }}>
              ¿Olvidaste tu contraseña?
            </button>
          </form>
        )}

        {paso === 'olvido' && (
          <form className="tarjeta grid gap-4 p-5" onSubmit={enviarEnlace}>
            <h2 className="font-semibold">Restablecer contraseña</h2>
            <label className="grid gap-1">
              <span className="etiqueta">Correo</span>
              <input id="correo-olvido" className="campo" type="email" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
            </label>
            {error && <Aviso tipo="error">{error}</Aviso>}
            {info && <Aviso tipo="ok">{info}</Aviso>}
            <button className="boton-principal" type="submit" disabled={enviando}>Enviar enlace</button>
            <button type="button" className="text-sm text-tenue hover:underline" onClick={() => { setPaso('credenciales'); setInfo(null); }}>
              Volver
            </button>
          </form>
        )}

        {ES_DEMO && paso === 'credenciales' && (
          <div className="tarjeta grid gap-2 p-5 text-center">
            <p className="text-sm text-tenue">¿Solo quieres conocer la app? Entra sin cuenta: puedes recorrer todo, pero no registrar ni cambiar datos.</p>
            <button type="button" className="boton" disabled={enviando} onClick={() => void ingresarComoInvitado()}>{entrandoInvitado ? 'Entrando…' : 'Entrar como invitado (solo lectura)'}</button>
          </div>
        )}
        <p className="text-center text-sm text-tenue">¿No tienes cuenta? Pídele acceso al administrador.</p>
      </div>
    </main>
  );
}
