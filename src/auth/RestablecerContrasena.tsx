import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { useSesion } from './sesion';
import { Aviso, Cargando } from '../ui/Estados';
import { Logo } from '../ui/Logo';

/** Se llega aquí desde el enlace de invitación o de restablecer contraseña. */
export function RestablecerContrasena() {
  const { sesion, cargando } = useSesion();
  const navegar = useNavigate();
  const [clave, setClave] = useState('');
  const [repetir, setRepetir] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (cargando) return <Cargando pantallaCompleta />;

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (clave.length < 10) return setError('Usa al menos 10 caracteres.');
    if (clave !== repetir) return setError('Las dos contraseñas no coinciden.');
    setEnviando(true);
    const { error: err } = await supabase.auth.updateUser({ password: clave });
    setEnviando(false);
    if (err) return setError(mensajeDeError(err));
    // Recargar limpia el estado de "recuperación" y entra a la app.
    navegar('/', { replace: true });
    window.location.reload();
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="grid w-full max-w-sm gap-6">
        <div className="grid justify-items-center gap-2 text-center">
          <Logo className="h-14 w-14" />
          <h1 className="text-xl font-bold">Crea tu contraseña</h1>
        </div>
        {!sesion ? (
          <div className="tarjeta grid gap-3 p-5">
            <Aviso tipo="error">El enlace no es válido o ya venció. Pide uno nuevo.</Aviso>
            <Link to="/ingresar" className="boton">Ir a ingresar</Link>
          </div>
        ) : (
          <form className="tarjeta grid gap-4 p-5" onSubmit={guardar}>
            <p className="text-sm text-tenue">Cuenta: {sesion.user.email}</p>
            <label className="grid gap-1">
              <span className="etiqueta">Contraseña nueva (mínimo 10 caracteres)</span>
              <input id="clave-nueva" className="campo" type="password" autoComplete="new-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
            </label>
            <label className="grid gap-1">
              <span className="etiqueta">Repite la contraseña</span>
              <input id="clave-repetir" className="campo" type="password" autoComplete="new-password" required value={repetir} onChange={(e) => setRepetir(e.target.value)} />
            </label>
            {error && <Aviso tipo="error">{error}</Aviso>}
            <button className="boton-principal" type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar y entrar'}</button>
          </form>
        )}
      </div>
    </main>
  );
}
