import { useEffect } from 'react';
import { Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSesion } from './sesion';
import { Cargando } from '../ui/Estados';
import { VerificarDosPasos } from './VerificarDosPasos';
import { ActivarDosPasos } from './ActivarDosPasos';

/** Protege las rutas internas: sin sesión manda a ingresar; usuario desactivado no entra. */
export function RequiereSesion() {
  const { sesion, perfil, cargando, recuperando, faltaCodigo, sinDosPasos, salir, cerroSesion } = useSesion();
  const ubicacion = useLocation();
  const queryClient = useQueryClient();
  // En cada cambio de pantalla se confirma que el usuario sigue activo.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ['perfil'] });
  }, [ubicacion.pathname, queryClient]);

  if (cargando) return <Cargando pantallaCompleta />;
  // Si la sesión venció, al volver a ingresar regresa a la misma página; si cerró con «Salir», no.
  if (!sesion) return <Navigate to="/ingresar" replace state={cerroSesion ? undefined : { desde: ubicacion.pathname }} />;
  if (recuperando) return <Navigate to="/restablecer" replace />;
  // Con la verificación en dos pasos activa, no se entra sin el código (aunque la sesión ya exista).
  if (faltaCodigo) return <VerificarDosPasos />;

  if (!perfil || !perfil.activo) {
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <div className="tarjeta grid max-w-sm gap-3 p-6 text-center">
          <h1 className="text-lg font-semibold">Tu usuario está desactivado</h1>
          <p className="text-tenue">Si crees que es un error, comunícate con el administrador.</p>
          <button className="boton-principal" onClick={() => void queryClient.invalidateQueries({ queryKey: ['perfil'] })}>Volver a intentar</button>
          <button className="boton" onClick={() => void salir()}>Salir</button>
        </div>
      </main>
    );
  }
  // El administrador no entra sin la verificación en dos pasos: primero la activa.
  if (perfil.es_admin && sinDosPasos) return <ActivarDosPasos />;
  // Al cambiar de pantalla se empieza arriba (y «Atrás» vuelve a donde estabas), no a media página.
  return (
    <>
      <ScrollRestoration />
      <Outlet />
    </>
  );
}
