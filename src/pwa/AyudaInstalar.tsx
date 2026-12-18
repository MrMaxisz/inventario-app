import { useState } from 'react';
import { esAppInstalada, esIOS, instalar, usePuedeInstalar } from './instalar';
import { esEscritorio } from '../escritorio/escritorio';

const CLAVE = 'inventario:instalar-oculto';

/** Tarjeta para poner la app en la pantalla de inicio. Se oculta si ya está instalada o si la persona dice «Ahora no». */
export function AyudaInstalar() {
  const evento = usePuedeInstalar();
  const [oculto, setOculto] = useState(() => localStorage.getItem(CLAVE) === '1');
  const ios = esIOS();

  // En el escritorio la app ya está instalada (es el programa de Windows).
  if (oculto || esEscritorio() || esAppInstalada() || (!evento && !ios)) return null;

  const ocultar = () => {
    localStorage.setItem(CLAVE, '1');
    setOculto(true);
  };

  return (
    <section className="tarjeta flex flex-wrap items-center gap-3 p-4" aria-label="Instalar la app">
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="font-semibold">Instala la app en este dispositivo</p>
        {evento ? (
          <p className="text-sm text-tenue">Queda como un ícono en tu pantalla de inicio y abre sin la barra del navegador.</p>
        ) : (
          <p className="text-sm text-tenue">
            En Safari, toca <b>Compartir</b> <span aria-hidden="true">(el cuadro con la flecha ↑)</span> y luego <b>«Agregar a pantalla de inicio»</b>.
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <button type="button" className="boton" onClick={ocultar}>Ahora no</button>
        {evento && <button type="button" className="boton-principal" onClick={() => void instalar()}>Instalar</button>}
      </div>
    </section>
  );
}
