import { useState, type FormEvent } from 'react';
import type { EmailOtpType } from '@supabase/supabase-js';
import { Link, useNavigate } from 'react-router';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { useSesion } from './sesion';
import { Aviso, Cargando } from '../ui/Estados';
import { Logo } from '../ui/Logo';

/** Código del enlace para compartir (?token_hash=…&tipo=invite|recovery). */
function codigoDelEnlace(): { tokenHash: string; tipo: EmailOtpType } | null {
  const q = new URLSearchParams(window.location.search);
  const tokenHash = q.get('token_hash');
  const tipo = q.get('tipo');
  if (!tokenHash || (tipo !== 'invite' && tipo !== 'recovery')) return null;
  return { tokenHash, tipo };
}

/**
 * Se llega aquí desde el enlace de invitación o de restablecer contraseña.
 * El enlace para compartir trae el código en la dirección y no se usa al abrir la
 * página: la vista previa de WhatsApp la abre sola y gastaría el código de un
 * solo uso. Se usa cuando la persona toca «Continuar».
 */
export function RestablecerContrasena() {
  const { sesion, cargando, faltaCodigo } = useSesion();
  const navegar = useNavigate();
  const [codigo, setCodigo] = useState(codigoDelEnlace);
  const [verificando, setVerificando] = useState(false);
  const [enlaceVencido, setEnlaceVencido] = useState(false);
  // Quien tiene verificación en dos pasos debe escribir el código antes de cambiar
  // la contraseña: Supabase lo exige (sesión «aal2»).
  const [pedirCodigo, setPedirCodigo] = useState(false);
  const [codigoApp, setCodigoApp] = useState('');
  const necesitaCodigo = faltaCodigo || pedirCodigo;
  const [clave, setClave] = useState('');
  const [repetir, setRepetir] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (cargando) return <Cargando pantallaCompleta />;

  async function continuar() {
    if (!codigo) return;
    setVerificando(true);
    const { error: err } = await supabase.auth.verifyOtp({ token_hash: codigo.tokenHash, type: codigo.tipo });
    setVerificando(false);
    // Quita el código de la dirección: ya se usó (o no sirve).
    window.history.replaceState(null, '', window.location.pathname);
    setCodigo(null);
    if (err) setEnlaceVencido(true);
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (clave.length < 10) return setError('Usa al menos 10 caracteres.');
    if (clave !== repetir) return setError('Las dos contraseñas no coinciden.');
    setEnviando(true);
    if (necesitaCodigo) {
      const { data: factores } = await supabase.auth.mfa.listFactors();
      const totp = factores?.totp.find((f) => f.status === 'verified');
      if (!totp) {
        setEnviando(false);
        return setError('No se encontró tu app autenticadora. Pide al administrador que te quite la verificación en dos pasos.');
      }
      const { error: errCodigo } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code: codigoApp.trim() });
      if (errCodigo) {
        setEnviando(false);
        return setError('El código no es válido o ya venció. Escribe el código actual de tu app autenticadora.');
      }
    }
    const { error: err } = await supabase.auth.updateUser({ password: clave });
    setEnviando(false);
    if (err) {
      if (/aal2/i.test(err.message)) {
        setPedirCodigo(true);
        return setError('Tienes la verificación en dos pasos activada: escribe el código de 6 dígitos de tu app autenticadora y vuelve a tocar «Guardar y entrar».');
      }
      return setError(mensajeDeError(err));
    }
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
        {codigo ? (
          <div className="tarjeta grid gap-3 p-5">
            <p className="text-sm">Te invitaron al inventario de obras. Toca <b>Continuar</b> para crear tu contraseña.</p>
            <button className="boton-principal" type="button" onClick={() => void continuar()} disabled={verificando}>
              {verificando ? 'Abriendo…' : 'Continuar'}
            </button>
          </div>
        ) : !sesion || enlaceVencido ? (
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
            {necesitaCodigo && (
              <label className="grid gap-1">
                <span className="etiqueta">Código de 6 dígitos de tu app autenticadora</span>
                <input id="codigo-dos-pasos" className="campo num tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={codigoApp} onChange={(e) => setCodigoApp(e.target.value)} />
                <span className="text-xs text-tenue">Tienes la verificación en dos pasos activada: sin el código no se puede cambiar la contraseña.</span>
              </label>
            )}
            {error && <Aviso tipo="error">{error}</Aviso>}
            <button className="boton-principal" type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar y entrar'}</button>
          </form>
        )}
      </div>
    </main>
  );
}
