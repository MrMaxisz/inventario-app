import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useSugerenciasSinResponder } from '../ayuda/sinResponder';
import { useSesion } from '../auth/sesion';
import { useEnLinea } from '../lib/useEnLinea';
import { Logo } from '../ui/Logo';

export function EstadoConexion() {
  const enLinea = useEnLinea();
  return enLinea ? (
    <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-ok"><span className="h-2 w-2 rounded-full bg-ok" />En línea</span>
  ) : (
    <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-error"><span className="h-2 w-2 rounded-full bg-error" />Sin conexión</span>
  );
}

/** Franjas visibles en todas las pantallas: sin internet, y cuando se entró como invitado. */
export function FranjaSinConexion() {
  const enLinea = useEnLinea();
  const { esInvitado } = useSesion();
  return (
    <>
      {esInvitado && (
        <div className="bg-alerta-fondo px-4 py-2 text-center text-sm font-semibold text-alerta">
          Entraste como invitado: solo puedes consultar. Los datos son ficticios.
        </div>
      )}
      {!enLinea && (
        <div role="alert" className="bg-error-fondo px-4 py-2 text-center text-sm font-semibold text-error">
          Sin conexión: no se pueden registrar movimientos. Los datos se actualizan al volver la señal.
        </div>
      )}
    </>
  );
}

/** Enlace a «Ayuda». Al administrador le muestra cuántos mensajes del personal esperan respuesta. */
export function EnlaceAyuda({ className, children = 'Ayuda' }: { className?: string; children?: ReactNode }) {
  const { perfil } = useSesion();
  const esAdmin = !!perfil?.es_admin;
  const sinResponder = useSugerenciasSinResponder(esAdmin).data ?? 0;
  return (
    <Link to={esAdmin && sinResponder > 0 ? '/ayuda?ver=bandeja' : '/ayuda'} className={`inline-flex items-center gap-1.5 ${className ?? ''}`}>
      {children}
      {sinResponder > 0 && (
        <span className="min-w-5 rounded-full bg-alerta px-1.5 text-center text-xs font-bold leading-5 text-white" aria-label={`${sinResponder} ${sinResponder === 1 ? 'mensaje' : 'mensajes'} sin responder`}>{sinResponder}</span>
      )}
    </Link>
  );
}

export function BarraSuperior() {
  const { perfil, salir } = useSesion();
  return (
    <>
      <FranjaSinConexion />
      <header className="sticky top-0 z-20 border-b border-linea bg-superficie/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
          <Link to="/" className="flex items-center gap-2 font-bold">
            <Logo className="h-7 w-7" />
            <span>Inventario</span>
          </Link>
          <div className="flex items-center gap-4">
            <EstadoConexion />
            <Link to="/cuenta" className="whitespace-nowrap text-sm font-medium text-tenue hover:text-tinta" title="Mi cuenta"><span className="hidden sm:inline">{perfil?.nombre}</span><span className="sm:hidden">Cuenta</span></Link>
            <Link to="/catalogo" className="hidden text-sm font-medium text-tenue hover:text-tinta sm:inline">Catálogo</Link>
            <EnlaceAyuda className="text-sm font-medium text-tenue hover:text-tinta" />
            {perfil?.es_admin && <Link to="/admin/usuarios" className="text-sm font-medium text-tenue hover:text-tinta">Usuarios</Link>}
            <button className="text-sm font-medium text-tenue hover:text-tinta" onClick={() => void salir()}>Salir</button>
          </div>
        </div>
      </header>
    </>
  );
}
