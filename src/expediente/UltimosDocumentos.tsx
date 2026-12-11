import { Link } from 'react-router';
import { fmtFecha } from '../lib/formato';
import { Cargando, ErrorDeCarga } from '../ui/Estados';
import { TIPOS_DOCUMENTO, useDocumentos } from './api';

export function UltimosDocumentos({ proyecto }: { proyecto: string }) {
  const documentos = useDocumentos(proyecto, 3);
  return (
    <section className="tarjeta grid gap-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Últimos documentos</h2>
        <Link className="text-sm underline" to={'/p/' + proyecto + '/expediente'}>Ir al Expediente</Link>
      </div>
      {documentos.isPending && <Cargando />}
      {documentos.isError && <ErrorDeCarga error={documentos.error} reintentar={() => void documentos.refetch()} />}
      {documentos.isSuccess && (documentos.data.length ? (
        <ul className="divide-y divide-linea">
          {documentos.data.map((d) => (
            <li key={d.id} className="grid gap-0.5 py-2">
              <span className="wrap-break-word text-sm font-medium">{d.nombre}</span>
              <span className="text-xs text-tenue">{TIPOS_DOCUMENTO[d.tipo as keyof typeof TIPOS_DOCUMENTO]} · {fmtFecha(d.subido_en)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-tenue">Todavía no hay documentos.</p>)}
    </section>
  );
}
