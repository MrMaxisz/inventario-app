import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useSesion } from './sesion';
import { Aviso } from '../ui/Estados';
import { Logo } from '../ui/Logo';

/**
 * Pide el código de la app autenticadora a quien activó la verificación en dos pasos
 * y todavía no lo escribió en esta sesión (al ingresar, o en una sesión abierta antes).
 * Sin el código, la base no reconoce los permisos de administrador.
 */
export function VerificarDosPasos() {
  const { salir } = useSesion();
  const queryClient = useQueryClient();
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function verificar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    const { data: factores, error: errF } = await supabase.auth.mfa.listFactors();
    const totp = factores?.totp.find((f) => f.status === 'verified');
    if (errF || !totp) {
      setEnviando(false);
      setError('No se encontró tu app autenticadora. Comunícate con el administrador.');
      return;
    }
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code: codigo.trim() });
    setEnviando(false);
    if (err) {
      setError('El código no es válido o ya venció. Escribe el código actual de tu app.');
      return;
    }
    // La sesión ya tiene el segundo paso: se vuelve a pedir todo con los permisos completos.
    void queryClient.invalidateQueries();
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="grid w-full max-w-sm gap-6">
        <div className="grid justify-items-center gap-2 text-center">
          <Logo className="h-14 w-14" />
          <h1 className="text-xl font-bold">Inventario por proyecto</h1>
          <p className="text-sm text-tenue">Verificación en dos pasos</p>
        </div>
        <form className="tarjeta grid gap-4 p-5" onSubmit={verificar}>
          <label className="grid gap-1">
            <span className="etiqueta">Código de 6 dígitos de tu app autenticadora</span>
            <input id="codigo" className="campo num tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </label>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <button className="boton-principal" type="submit" disabled={enviando}>{enviando ? 'Verificando…' : 'Verificar'}</button>
          <button type="button" className="text-sm text-tenue hover:underline" onClick={() => void salir()}>Salir</button>
        </form>
      </div>
    </main>
  );
}
