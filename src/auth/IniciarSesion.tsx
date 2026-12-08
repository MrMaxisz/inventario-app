import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { useSesion } from './sesion';
import { urlRestablecer } from '../escritorio/escritorio';
import { Aviso } from '../ui/Estados';
import { Logo } from '../ui/Logo';

type Paso = 'credenciales' | 'olvido';

export function IniciarSesion() {
  const { sesion, cargando } = useSesion();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const destino = (ubicacion.state as { desde?: string } | null)?.desde ?? '/';

  const [paso, setPaso] = useState<Paso>('credenciales');
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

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
          <p className="text-sm text-tenue">
            {paso === 'olvido' ? 'Restablecer contraseña' : 'Ingresa con tu cuenta'}
          </p>
        </div>

        {paso === 'credenciales' && (
          <form className="tarjeta grid gap-4 p-5" onSubmit={ingresar}>
            <label className="grid gap-1">
              <span className="etiqueta">Correo</span>
              <input id="correo" className="campo" type="email" autoComplete="username" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
            </label>
            <label className="grid gap-1">
              <span className="etiqueta">Contraseña</span>
              <input id="clave" className="campo" type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
            </label>
            {error && <Aviso tipo="error">{error}</Aviso>}
            <button className="boton-principal" type="submit" disabled={enviando}>{enviando ? 'Ingresando…' : 'Ingresar'}</button>
            <button type="button" className="text-sm text-tenue underline-offset-2 hover:underline" onClick={() => { setPaso('olvido'); setError(null); }}>
              ¿Olvidaste tu contraseña?
            </button>
          </form>
        )}

        {paso === 'olvido' && (
          <form className="tarjeta grid gap-4 p-5" onSubmit={enviarEnlace}>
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

        <p className="text-center text-sm text-tenue">¿No tienes cuenta? Pídele acceso al administrador.</p>
      </div>
    </main>
  );
}
