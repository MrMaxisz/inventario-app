import { Verificacion2Pasos } from '../cuenta/MiCuenta';
import { Logo } from '../ui/Logo';
import { useSesion } from './sesion';

/** Pantalla obligatoria para el administrador que todavía no activó la verificación en dos pasos. */
export function ActivarDosPasos() {
  const { salir } = useSesion();
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="grid w-full max-w-lg gap-4">
        <div className="grid justify-items-center gap-2 text-center">
          <Logo className="h-12 w-12" />
          <h1 className="text-xl font-bold">Activa la verificación en dos pasos</h1>
          <p className="text-sm text-tenue">
            Eres administrador: para proteger las cuentas y los datos de todos, necesitas un código del celular además de la contraseña. Es un paso de un par de minutos y solo se hace una vez.
          </p>
        </div>
        <Verificacion2Pasos />
        <button className="boton justify-self-center" onClick={() => void salir()}>Salir</button>
      </div>
    </main>
  );
}
