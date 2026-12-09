import { fmtNumero, fmtUsd } from '../lib/formato';
import { Aviso, Cargando, ErrorDeCarga } from '../ui/Estados';
import { useProyeccionCierre } from './apiImprevistos';

export function ProyeccionCierre({ proyecto }: { proyecto: string }) {
  const consulta = useProyeccionCierre(proyecto, true);
  const p = consulta.data;
  return (
    <section className="tarjeta grid gap-3 p-4" aria-labelledby="titulo-proyeccion">
      <h2 id="titulo-proyeccion" className="text-lg font-semibold">Proyección al cierre</h2>
      {consulta.isPending && <Cargando />}
      {consulta.isError && <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />}
      {p && (
        <>
          {p.asignado_usd > 0 ? (
            <p className={p.saldo_proyectado_usd < 0 ? 'text-error' : undefined}>
              Al ritmo actual terminarías con <strong className="num">{fmtUsd(Math.abs(p.saldo_proyectado_usd))} {p.saldo_proyectado_usd < 0 ? 'de sobrecosto' : 'de ahorro'}</strong>.
            </p>
          ) : (
            <p>
              Gasto proyectado al cierre: <strong className="num">{fmtUsd(p.proyectado_usd)}</strong>. Para saber si habrá ahorro o sobrecosto, carga el monto de materiales en las partidas.
            </p>
          )}
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {([
              ['Asignado a materiales', p.asignado_usd],
              ['Ejecutado', p.ejecutado_usd],
              ['Comprometido', p.comprometido_usd],
              ['Por comprar', p.por_comprar_usd],
              ['Imprevistos abiertos', p.imprevistos_abiertos_usd],
              ['Gasto proyectado', p.proyectado_usd],
            ] as const).map(([titulo, monto]) => (
              <div key={titulo}><dt className="text-tenue">{titulo}</dt><dd className="num font-semibold">{fmtUsd(monto)}</dd></div>
            ))}
          </dl>
          {p.lineas_sin_precio > 0 && (
            <Aviso tipo="alerta">La proyección está incompleta. {fmtNumero(p.lineas_sin_precio)} {p.lineas_sin_precio === 1 ? 'línea sin precio quedó fuera' : 'líneas sin precio quedaron fuera'} del cálculo.</Aviso>
          )}
        </>
      )}
    </section>
  );
}
