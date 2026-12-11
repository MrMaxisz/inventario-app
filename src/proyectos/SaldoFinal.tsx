import { fmtUsd } from '../lib/formato';
import { Cargando, ErrorDeCarga } from '../ui/Estados';
import { ESTADOS_IMPREVISTO, useImprevistos, useProyeccionCierre, type EstadoImprevisto } from '../presupuesto/apiImprevistos';

const estados = Object.keys(ESTADOS_IMPREVISTO) as EstadoImprevisto[];
const etiquetas: Record<EstadoImprevisto, string> = {
  abierto: 'Abiertos', resuelto: 'Resueltos', descartado: 'Descartados',
};

export function SaldoFinal({ proyecto, archivado }: { proyecto: string; archivado: boolean }) {
  const imprevistos = useImprevistos(proyecto, true);
  const proyeccion = useProyeccionCierre(proyecto, true);
  const totales = { abierto: 0, resuelto: 0, descartado: 0 };
  const cuentas = { abierto: 0, resuelto: 0, descartado: 0 };
  for (const i of imprevistos.data ?? []) {
    const estado = i.estado as EstadoImprevisto;
    totales[estado] += Math.round(Number(i.monto_estimado_usd) * 100);
    cuentas[estado]++;
  }
  return (
    <div className="grid gap-2 border-t border-linea pt-3">
      <h3 className="text-sm font-semibold">Imprevistos</h3>
      {imprevistos.isPending && <Cargando />}
      {imprevistos.isError && <ErrorDeCarga error={imprevistos.error} reintentar={() => void imprevistos.refetch()} />}
      {imprevistos.isSuccess && (
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {estados.map((e) => (
            <div key={e}>
              <dt className="text-tenue">{etiquetas[e]} ({cuentas[e]})</dt>
              <dd className="num font-semibold">{fmtUsd(totales[e] / 100)}</dd>
            </div>
          ))}
        </dl>
      )}
      {proyeccion.isPending && <Cargando />}
      {proyeccion.isError && <ErrorDeCarga error={proyeccion.error} reintentar={() => void proyeccion.refetch()} />}
      {proyeccion.data && (
        <>
          {proyeccion.data.asignado_usd > 0 ? (
            <p className="text-sm">{archivado ? 'Saldo final de materiales' : 'Saldo proyectado de materiales'} <b className="num">{fmtUsd(proyeccion.data.saldo_proyectado_usd)}</b> <span className="text-tenue">(contra {fmtUsd(proyeccion.data.asignado_usd)} de materiales en las partidas)</span></p>
          ) : (
            <p className="text-sm">{archivado ? 'Gasto final de materiales' : 'Gasto proyectado de materiales'} <b className="num">{fmtUsd(proyeccion.data.proyectado_usd)}</b>. <span className="text-tenue">No hay monto de materiales en las partidas para calcular el saldo.</span></p>
          )}
          {proyeccion.data.lineas_sin_precio > 0 && <p className="text-xs text-tenue">El saldo excluye las líneas sin precio.</p>}
        </>
      )}
    </div>
  );
}
