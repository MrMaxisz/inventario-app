import { useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useSugerenciasSinResponder } from '../ayuda/sinResponder';
import { useSesion } from '../auth/sesion';
import { Rangos } from '../ui/Estados';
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

/** Lleva el foco al contenido principal sin pasar por todo el menú. */
function saltarAlContenido(e: MouseEvent<HTMLAnchorElement>) {
  e.preventDefault();
  const main = document.querySelector('main');
  if (!main) return;
  main.setAttribute('tabindex', '-1');
  main.focus();
}

/** Franjas visibles en todas las pantallas (sin internet, invitado) y el enlace «Saltar al contenido». */
export function FranjaSinConexion() {
  const enLinea = useEnLinea();
  const { esInvitado } = useSesion();
  const caja = useRef<HTMLDivElement>(null);
  // En PC las franjas quedan fijas arriba; su altura (--alto-franjas) la descuentan
  // el menú lateral y la barra superior para no quedar tapados ni cortados.
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const raiz = document.documentElement;
    const medir = () => raiz.style.setProperty('--alto-franjas', `${el.offsetHeight}px`);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => { obs.disconnect(); raiz.style.removeProperty('--alto-franjas'); };
  }, []);
  return (
    <div ref={caja} className="z-30 md:sticky md:top-0">
      <a href="#contenido" className="saltar" onClick={saltarAlContenido}>Saltar al contenido</a>
      {esInvitado && (
        <div className="bg-alerta-fondo px-4 py-1.5 text-center text-xs font-semibold text-alerta sm:py-2 sm:text-sm">
          <span className="sm:hidden">Invitado: solo consulta · datos ficticios</span>
          <span className="max-sm:hidden">Entraste como invitado: solo puedes consultar. Los datos son ficticios.</span>
        </div>
      )}
      {!enLinea && (
        <div role="alert" className="bg-error-fondo px-4 py-2 text-center text-sm font-semibold text-error">
          Sin conexión: no se pueden registrar movimientos. Los datos se actualizan al volver la señal.
        </div>
      )}
    </div>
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

const ENLACE = 'inline-flex min-h-11 items-center whitespace-nowrap text-sm font-medium text-tenue hover:text-tinta';

export function BarraSuperior() {
  const { perfil, salir } = useSesion();
  return (
    <>
      <FranjaSinConexion />
      <header className="sticky top-0 z-20 border-b border-linea bg-superficie/95 pt-[env(safe-area-inset-top)] backdrop-blur md:top-(--alto-franjas,0px)">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
          <Link to="/" className="flex items-center gap-2 font-bold">
            <Logo className="h-7 w-7" />
            <span className="hidden sm:inline">Inventario</span>
          </Link>
          {/* En el celular, cada enlace mide al menos 44 px de alto para tocarlo con guantes. */}
          <div className="flex items-center gap-3 sm:gap-4">
            <EstadoConexion />
            <Link to="/cuenta" className={`${ENLACE} gap-1.5`} title="Mi cuenta"><span className="hidden sm:inline">{perfil?.nombre}</span><span className="hidden sm:inline"><Rangos esAdmin={!!perfil?.es_admin} esCeo={!!perfil?.es_ceo} /></span><span className="sm:hidden">Cuenta</span></Link>
            <Link to="/catalogo" className={ENLACE}>Catálogo</Link>
            <EnlaceAyuda className={ENLACE} />
            {perfil?.es_admin && <Link to="/admin/usuarios" className={ENLACE}>Usuarios</Link>}
            <button className={ENLACE} onClick={() => void salir()}>Salir</button>
          </div>
        </div>
      </header>
    </>
  );
}
