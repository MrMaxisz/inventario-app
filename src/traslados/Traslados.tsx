import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtFecha } from '../lib/formato';
import { useProyecto } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { PillEstadoTraslado, numeroTraslado, puedeMoverTraslados, useTrasladosEnVivo } from './api';

type Filtro = 'por_recibir' | 'enviados' | 'todos';

export function Traslados() {
  const proyecto = useProyecto();
  const base = ['traslados', proyecto.id];
  useTrasladosEnVivo(proyecto.id, [base]);
  const [filtro, setFiltro] = useState<Filtro>('por_recibir');

  const consulta = useQuery({
    queryKey: [...base, 'lista'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('traslados')
        .select('id, numero, estado, proyecto_id, proyecto_destino, origen_nombre, destino_nombre, motivo, enviado_en, recibido_en, lineas:traslado_lineas(count)')
        .or(`proyecto_id.eq.${proyecto.id},proyecto_destino.eq.${proyecto.id}`)
        .order('enviado_en', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

  const todos = consulta.data ?? [];
  const porRecibir = todos.filter((t) => t.proyecto_destino === proyecto.id && t.estado === 'en_camino');
  const filas = filtro === 'por_recibir' ? porRecibir
    : filtro === 'enviados' ? todos.filter((t) => t.proyecto_id === proyecto.id) : todos;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Traslados</h1>
          <p className="text-sm text-tenue">Material que va de una obra a otra. Sale al enviarlo y entra cuando la obra que recibe confirma lo que llegó.</p>
        </div>
        {puedeMoverTraslados(proyecto) && (
          <Link to={`/p/${proyecto.id}/registrar/salida?tipo=traslado`} className="boton-principal">＋ Enviar a otra obra</Link>
        )}
      </div>

      <div className="fila-chips" role="group" aria-label="Filtro">
        {([['por_recibir', `Por recibir${consulta.data ? ` (${porRecibir.length})` : ''}`], ['enviados', 'Enviados'], ['todos', 'Todos']] as const).map(([valor, nombre]) => (
          <button key={valor} type="button" aria-pressed={filtro === valor} className={`chip ${filtro === valor ? 'chip-activo' : ''}`} onClick={() => setFiltro(valor)}>
            {nombre}
          </button>
        ))}
      </div>

      {consulta.isPending ? <Cargando /> : consulta.isError ? (
        <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />
      ) : filas.length === 0 ? (
        <Vacio titulo={filtro === 'por_recibir' ? 'No hay traslados en camino hacia esta obra' : 'No hay traslados con este filtro'}>
          {filtro === 'por_recibir' ? 'Cuando otra obra te envíe material, aparecerá aquí para confirmar lo que llegó.' : 'Prueba con otro filtro.'}
        </Vacio>
      ) : (
        <ul className="tarjeta divide-y divide-linea">
          {filas.map((t) => {
            const sale = t.proyecto_id === proyecto.id;
            const n = t.lineas[0]?.count ?? 0;
            return (
              <li key={t.id}>
                <Link to={t.id} className="grid gap-0.5 px-3 py-2.5 hover:bg-suave active:bg-suave md:grid-cols-[6rem_7rem_minmax(0,1fr)_7rem] md:items-center md:gap-3">
                  <span className="hidden font-mono text-sm text-tenue md:block">{numeroTraslado(t.numero)}</span>
                  <span className="hidden text-sm text-tenue md:block">{fmtFecha(t.enviado_en)}</span>
                  <span className="min-w-0">
                    <span className="flex items-center justify-between gap-2">
                      <b className="truncate">{sale ? `A ${t.destino_nombre}` : `De ${t.origen_nombre}`}</b>
                      <span className="md:hidden"><PillEstadoTraslado estado={t.estado} /></span>
                    </span>
                    <span className="block truncate text-sm text-tenue">
                      <span className="font-mono md:hidden">{numeroTraslado(t.numero)} · {fmtFecha(t.enviado_en)} · </span>
                      {n} {n === 1 ? 'material' : 'materiales'} · {t.motivo}
                    </span>
                  </span>
                  <span className="hidden md:block md:text-right"><PillEstadoTraslado estado={t.estado} /></span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
