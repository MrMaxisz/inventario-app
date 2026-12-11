import { useQuery } from '@tanstack/react-query';
import type { Database } from '../lib/database.types';
import { supabase, type Tablas } from '../lib/supabase';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import type { ProyectoActual } from '../proyectos/proyecto';
import type { EstadoRequisicion } from './comun';

export type Cotizacion = Database['public']['Functions']['comparativo_cotizaciones']['Returns'][number] & {
  datos: Tablas['cotizaciones']['Row'];
  precios: Record<string, number>;
};

export type LineaParaCotizar = {
  id: string;
  cantidad: number;
  unidad: string;
  material: { codigo: string; descripcion: string } | null;
};

export type Transporte = 'incluido' | 'recoger' | 'cobrado';
export const nombreTransporte: Record<Transporte, string> = {
  incluido: 'Incluido',
  recoger: 'Hay que recoger',
  cobrado: 'Cobrado aparte',
};

export const claveCotizaciones = (proyectoId: string, requisicionId: string | undefined) =>
  ['cotizaciones', proyectoId, requisicionId] as const;

export function useCotizaciones(proyecto: ProyectoActual, requisicionId: string | undefined, estado: EstadoRequisicion | undefined) {
  const { esAdmin, rol, verCostos } = proyecto.permisos;
  const autorizado = esAdmin || rol === 'compras'
    || (verCostos && rol !== 'residente' && rol !== 'bodeguero' && rol !== 'tecnico');
  const visible = autorizado && !!requisicionId && (estado === 'aprobada' || estado === 'comprada' || estado === 'recibida');
  const clave = claveCotizaciones(proyecto.id, requisicionId);
  useCambiosEnVivo(visible ? proyecto.id : undefined, ['cotizaciones', 'cotizacion_lineas'], [clave]);

  const consulta = useQuery({
    queryKey: clave,
    enabled: visible,
    queryFn: async (): Promise<Cotizacion[]> => {
      const [comparativo, detalle] = await Promise.all([
        supabase.rpc('comparativo_cotizaciones', { p_requisicion: requisicionId! }),
        supabase.from('cotizaciones')
          .select('*, lineas:cotizacion_lineas(linea_id, precio_unitario)')
          .eq('requisicion_id', requisicionId!),
      ]);
      if (comparativo.error) throw comparativo.error;
      if (detalle.error) throw detalle.error;
      const datos = new Map(detalle.data.map((oferta) => [oferta.id, oferta]));
      return comparativo.data.flatMap((oferta) => {
        const fila = datos.get(oferta.cotizacion_id);
        if (!fila) return [];
        const { lineas, ...cotizacion } = fila;
        return [{
          ...oferta,
          datos: cotizacion,
          precios: Object.fromEntries(lineas.map((l) => [l.linea_id, Number(l.precio_unitario)])),
        }];
      });
    },
  });

  return { consulta, visible };
}
