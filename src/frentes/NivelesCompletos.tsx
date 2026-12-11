import { Link } from 'react-router';
import { fmtFecha, fmtNumero } from '../lib/formato';
import { Cargando, ErrorDeCarga } from '../ui/Estados';
import { useFrentesCompletos } from './api';

export function NivelesCompletos({ proyecto }: { proyecto: string }) {
  const completos = useFrentesCompletos(proyecto);
  const desde = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const recientes = (completos.data ?? []).filter((f) => f.completo_desde && Date.parse(f.completo_desde) >= desde);
  return (
    <section className="tarjeta grid gap-2 p-4">
      <h2 className="font-semibold">Niveles con todo el material recibido</h2>
      {completos.isPending && <Cargando />}
      {completos.isError && <ErrorDeCarga error={completos.error} reintentar={() => void completos.refetch()} />}
      {completos.isSuccess && (recientes.length ? (
        <ul className="divide-y divide-linea">
          {recientes.map((f) => (
            <li key={f.frente_id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
              <Link className="font-medium underline" to={'/p/' + proyecto + '/frentes#frente-' + f.frente_id}>{f.frente}</Link>
              <span className="text-tenue">{fmtFecha(f.completo_desde)} · {fmtNumero(f.total_lineas)} {f.total_lineas === 1 ? 'línea' : 'líneas'}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-tenue">Ningún frente se completó en los últimos 14 días.</p>)}
    </section>
  );
}
