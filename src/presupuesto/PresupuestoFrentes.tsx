import { useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { leerNumero } from '../catalogo/api';
import { mensajeDeError } from '../lib/errores';
import { exportarExcel, nombreArchivo } from '../lib/excel';
import { fmtUsd } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useEnLinea } from '../lib/useEnLinea';
import type { ProyectoActual } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import {
  guardarMontoFrente, puedeEditarPresupuesto, refrescarPresupuesto, useEstadoPresupuestoFrentes,
  type EstadoPresupuestoFrente,
} from './api';

const columnas = [
  { clave: 'asignado_usd', titulo: 'Asignado' },
  { clave: 'ejecutado_usd', titulo: 'Ejecutado' },
  { clave: 'comprometido_usd', titulo: 'Comprometido' },
  { clave: 'por_comprar_usd', titulo: 'Por comprar' },
  { clave: 'imprevistos_abiertos_usd', titulo: 'Imprevistos abiertos' },
  { clave: 'saldo_proyectado_usd', titulo: 'Saldo proyectado' },
  { clave: 'consumido_usd', titulo: 'Consumido' },
] as const;
type ColumnaMonto = typeof columnas[number]['clave'];
type MontosFrente = Pick<EstadoPresupuestoFrente, ColumnaMonto | 'lineas_sin_precio' | 'lineas_estimadas'>;

const ayuda = 'Asignado es el monto de materiales del frente. Ejecutado es el valor recibido, descontando reversiones. Comprometido es lo comprado que falta recibir. Por comprar es el valor de las líneas aprobadas que aún no se compran; usa el precio registrado o el de la cotización elegida. Si no hay ninguno, se estima con el costo promedio actual del material en el proyecto. Saldo proyectado es lo asignado menos lo ejecutado, lo comprometido, lo que falta comprar y los imprevistos abiertos. Consumido es el valor de las salidas del frente, descontando devoluciones y reversiones.';

export function PresupuestoFrentes({ proyecto, materialesPartidas }: { proyecto: ProyectoActual; materialesPartidas: number }) {
  const estado = useEstadoPresupuestoFrentes(proyecto.id);
  useCambiosEnVivo(proyecto.id, ['frentes', 'frente_montos'], [['presupuesto', proyecto.id, 'frentes']]);

  const filas = estado.data ?? [];
  const edita = puedeEditarPresupuesto(proyecto);
  const hayFrentes = filas.some((fila) => fila.frente_id !== null);
  const sumar = (clave: ColumnaMonto) => filas.reduce((suma, fila) => suma + Math.round(fila[clave] * 100), 0) / 100;
  const totales: MontosFrente = {
    asignado_usd: sumar('asignado_usd'),
    ejecutado_usd: sumar('ejecutado_usd'),
    comprometido_usd: sumar('comprometido_usd'),
    por_comprar_usd: sumar('por_comprar_usd'),
    imprevistos_abiertos_usd: sumar('imprevistos_abiertos_usd'),
    saldo_proyectado_usd: sumar('saldo_proyectado_usd'),
    consumido_usd: sumar('consumido_usd'),
    lineas_sin_precio: filas.reduce((suma, fila) => suma + fila.lineas_sin_precio, 0),
    lineas_estimadas: filas.reduce((suma, fila) => suma + fila.lineas_estimadas, 0),
  };

  const diferencia = (Math.round(totales.asignado_usd * 100) - Math.round(materialesPartidas * 100)) / 100;

  return (
    <section className="grid min-w-0 gap-3" aria-labelledby="titulo-presupuesto-frentes">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-presupuesto-frentes" className="text-lg font-semibold">Por nivel o frente</h2>
        {proyecto.permisos.exportar && estado.isSuccess && filas.length > 0 &&
          <ExportarFrentes proyecto={proyecto} filas={filas} totales={totales} />}
      </div>
      <p className="text-sm text-tenue">{ayuda}</p>

      {estado.isPending && <Cargando />}
      {estado.isError && <ErrorDeCarga error={estado.error} reintentar={() => void estado.refetch()} />}
      {estado.isSuccess && (
        <>
          {!hayFrentes && (
            <Vacio titulo="Este proyecto todavía no tiene niveles ni frentes">
              <Link to={'/p/' + proyecto.id + '/frentes'} className="font-medium underline">Niveles y frentes</Link>
            </Vacio>
          )}
          {totales.lineas_sin_precio > 0 && (
            <Aviso tipo="alerta">
              {totales.lineas_sin_precio} {totales.lineas_sin_precio === 1 ? 'línea sin precio no entra' : 'líneas sin precio no entran'} en el cálculo.
            </Aviso>
          )}
          {totales.lineas_estimadas > 0 && (
            <Aviso tipo="info">
              {totales.lineas_estimadas} {totales.lineas_estimadas === 1 ? 'línea por comprar está estimada' : 'líneas por comprar están estimadas'} con el costo promedio del material.
            </Aviso>
          )}
          {filas.length > 0 && (
            <div className="tarjeta desliza min-w-0" role="region" aria-labelledby="titulo-presupuesto-frentes" tabIndex={0}>
              <table className="w-full text-sm">
                <thead className="border-b border-linea text-xs text-tenue">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left font-medium">Nivel o frente</th>
                    {columnas.map(({ clave, titulo }) => (
                      <th key={clave} scope="col" className="px-3 py-2 text-right font-medium">{titulo}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {filas.map((fila) => (
                    <tr key={fila.frente_id ?? 'sin-frente'}>
                      <th scope="row" className="px-3 py-2 text-left font-medium">
                        {fila.frente}
                        {fila.activo === false && <span className="block text-xs font-normal text-tenue">Inactivo</span>}
                        {fila.lineas_sin_precio > 0 && (
                          <span className="block text-xs font-normal text-tenue">
                            {fila.lineas_sin_precio} {fila.lineas_sin_precio === 1 ? 'línea' : 'líneas'} sin precio
                          </span>
                        )}
                        {fila.lineas_estimadas > 0 && (
                          <span className="block text-xs font-normal text-tenue">
                            {fila.lineas_estimadas} {fila.lineas_estimadas === 1 ? 'línea estimada' : 'líneas estimadas'}
                          </span>
                        )}
                      </th>
                      {columnas.map(({ clave }) => (
                        <td key={clave} className="px-3 py-2 text-right">
                          {clave === 'asignado_usd' && edita && fila.frente_id
                            ? <MontoAsignado proyectoId={proyecto.id} frenteId={fila.frente_id} frente={fila.frente} monto={fila.asignado_usd} />
                            : <ValorMonto clave={clave} monto={fila[clave]} asignado={fila.asignado_usd} />}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-linea bg-suave font-semibold">
                  <tr>
                    <th scope="row" className="px-3 py-2 text-left">Total</th>
                    {columnas.map(({ clave }) => (
                      <td key={clave} className="px-3 py-2 text-right"><ValorMonto clave={clave} monto={totales[clave]} asignado={totales.asignado_usd} /></td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {totales.asignado_usd > 0 && (
            <p className="text-sm text-tenue">
              Los frentes suman {fmtUsd(totales.asignado_usd)}; las partidas, {fmtUsd(materialesPartidas)}. La diferencia es de {fmtUsd(diferencia)}.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function ValorMonto({ clave, monto, asignado }: { clave: ColumnaMonto; monto: number; asignado: number }) {
  // Sin monto asignado no hay contra qué pasarse: se dice eso, sin alarma roja.
  if (clave === 'saldo_proyectado_usd' && asignado <= 0) {
    return <span className="text-xs whitespace-nowrap text-tenue">Sin monto asignado</span>;
  }
  if (clave === 'saldo_proyectado_usd' && monto < 0) {
    return <span className="num inline-block rounded-md bg-error-fondo px-2 py-1 text-xs font-semibold whitespace-nowrap text-error">Se pasa por {fmtUsd(-monto)}</span>;
  }
  return <span className={'num whitespace-nowrap' + (clave === 'consumido_usd' ? ' text-tenue' : '')}>{fmtUsd(monto)}</span>;
}

function MontoAsignado({ proyectoId, frenteId, frente, monto }: { proyectoId: string; frenteId: string; frente: string; monto: number }) {
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const botonEditar = useRef<HTMLButtonElement>(null);
  const [valor, setValor] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function cerrar() {
    setValor(null);
    setError(null);
    requestAnimationFrame(() => botonEditar.current?.focus());
  }

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (guardando || !enLinea || valor === null) return;
    const numero = leerNumero(valor);
    if (numero === null || numero < 0) {
      setError('Escribe un monto mayor o igual a cero.');
      return;
    }

    setGuardando(true);
    setError(null);
    try {
      await guardarMontoFrente(proyectoId, frenteId, numero);
      await refrescarPresupuesto(qc, proyectoId);
      cerrar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  }

  if (valor === null) {
    return (
      <button ref={botonEditar} type="button" className="num whitespace-nowrap underline"
        aria-label={'Editar monto asignado a ' + frente + ', ' + fmtUsd(monto)} onClick={() => setValor(monto.toFixed(2))}>
        {fmtUsd(monto)}
      </button>
    );
  }

  return (
    <form className="grid min-w-36 gap-1 text-left" onSubmit={(e) => void guardar(e)}>
      <input autoFocus className="campo num" type="text" inputMode="decimal" autoComplete="off"
        value={valor} onChange={(e) => setValor(e.target.value)} aria-label={'Monto asignado a ' + frente + ' en dólares'}
        disabled={guardando} />
      <div className="flex flex-wrap gap-1">
        <button type="submit" className="boton-principal" disabled={guardando || !enLinea}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="boton" disabled={guardando} onClick={cerrar}>Cancelar</button>
      </div>
      {!enLinea && <span className="text-xs text-tenue">Sin conexión.</span>}
      {error && <Aviso tipo="error">{error}</Aviso>}
    </form>
  );
}

function ExportarFrentes({ proyecto, filas, totales }: { proyecto: ProyectoActual; filas: EstadoPresupuestoFrente[]; totales: MontosFrente }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  type FilaExcel = MontosFrente & { frente: string };
  async function exportar() {
    setOcupado(true);
    setError(null);
    try {
      await exportarExcel(nombreArchivo('presupuesto-frentes', proyecto.codigo), [{
        nombre: 'Por nivel o frente',
        notas: ['Presupuesto por nivel o frente · ' + proyecto.codigo + ' · ' + proyecto.nombre, ayuda],
        columnas: [
          { titulo: 'Nivel o frente', valor: (fila: FilaExcel) => fila.frente, ancho: 36 },
          ...columnas.map(({ clave, titulo }) => ({ titulo, valor: (fila: FilaExcel) => fila[clave], formato: 'usd' as const })),
          { titulo: 'Líneas sin precio', valor: (fila: FilaExcel) => fila.lineas_sin_precio, formato: 'numero' },
          { titulo: 'Líneas estimadas', valor: (fila: FilaExcel) => fila.lineas_estimadas, formato: 'numero' },
        ],
        filas: [...filas, { ...totales, frente: 'Total' }],
      }]);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="grid justify-items-start gap-1">
      <button type="button" className="boton" disabled={ocupado} onClick={() => void exportar()}>
        {ocupado ? 'Preparando…' : 'Exportar frentes a Excel'}
      </button>
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  );
}
