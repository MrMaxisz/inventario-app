import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useSesion } from '../auth/sesion';
import { supabase } from '../lib/supabase';
import { fmtCantidad, fmtFechaHora } from '../lib/formato';
import { useProyecto } from '../proyectos/proyecto';
import { numeroRequisicion } from '../requisiciones/comun';
import { Cargando, ErrorDeCarga } from '../ui/Estados';
import { usePorRecoger } from '../recepcion/api';

export function LlegoMaterial() {
  const proyecto = useProyecto();
  const { perfil } = useSesion();
  const pendientes = usePorRecoger(proyecto);
  const llegadas = useQuery({
    queryKey: ['inicio', proyecto.id, 'llego-material', perfil?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('material_recibido_reciente', { p_proyecto: proyecto.id });
      if (error) throw error;
      const grupos = new Map<string, typeof data>();
      for (const linea of data) {
        const grupo = grupos.get(linea.movimiento_id);
        if (grupo) grupo.push(linea);
        else grupos.set(linea.movimiento_id, [linea]);
      }
      return [...grupos.values()];
    },
  });

  const pendientesPorRequisicion = new Map(pendientes.data?.map((lineas) => [lineas[0]!.requisicion_id, lineas]));

  return (
    <section className="tarjeta grid gap-3 p-4">
      <h2 className="font-semibold">Llegó material</h2>
      {llegadas.isPending ? <Cargando /> :
        llegadas.isError ? <ErrorDeCarga error={llegadas.error} reintentar={() => void llegadas.refetch()} /> :
        llegadas.data.length === 0 ? <p className="text-sm text-tenue">En los últimos 7 días no hubo entradas para tus requisiciones.</p> : (
          <ul className="divide-y divide-linea">
            {llegadas.data.map((lineas) => {
              const entrada = lineas[0]!;
              const porRecibir = pendientesPorRequisicion.get(entrada.requisicion_id) ?? [];
              return (
                <li key={entrada.movimiento_id} className="grid gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <Link className="font-semibold underline" to={`/p/${proyecto.id}/requisiciones/${entrada.requisicion_id}`}>
                      {numeroRequisicion(entrada.numero)}
                    </Link>
                    <time className="text-xs text-tenue" dateTime={entrada.recibido_en}>{fmtFechaHora(entrada.recibido_en)}</time>
                  </div>
                  <ul className="grid gap-2 text-sm">
                    {lineas.map((l) => (
                      <li key={l.linea_id} className="grid gap-0.5 rounded-md bg-suave p-2">
                        <span>{l.material_codigo} · {l.material_descripcion}</span>
                        <span className="num">
                          <b>Recibido {fmtCantidad(l.cantidad_recibida, l.unidad, true)}</b>
                          {!pendientes.data && l.cantidad_pendiente_base != null && <> · Falta {fmtCantidad(l.cantidad_pendiente_base, l.unidad_base, true)}</>}
                        </span>
                        {l.frente && <span className="text-tenue">Frente: {l.frente}</span>}
                      </li>
                    ))}
                  </ul>
                  {porRecibir.length > 0 && (
                    <div className="grid gap-1 text-sm">
                      <p className="font-semibold">Todavía falta</p>
                      <ul className="grid gap-1 text-tenue">
                        {porRecibir.map((l, i) => (
                          <li key={`${l.material_codigo}-${i}`}>
                            {l.material_codigo} · {l.material_descripcion} · {fmtCantidad(l.cantidad_pendiente, l.unidad, true)}
                            {l.frente && <> · {l.frente}</>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}
