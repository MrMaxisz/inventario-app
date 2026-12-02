import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';

/** Menú emergente: se cierra al navegar, con Escape o al tocar fuera de él. */
export function useMenu<T extends HTMLElement>() {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<T>(null);
  const ubicacion = useLocation();

  useEffect(() => setAbierto(false), [ubicacion.pathname, ubicacion.search]);
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', cerrar);
    document.addEventListener('keydown', cerrar);
    return () => {
      document.removeEventListener('mousedown', cerrar);
      document.removeEventListener('keydown', cerrar);
    };
  }, [abierto]);

  return { abierto, setAbierto, caja };
}
