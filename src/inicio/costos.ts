import { supabase } from '../lib/supabase';
import type { ProyectoActual } from '../proyectos/proyecto';
import { uno } from '../movimientos/Movimientos';
import { revertidos } from '../movimientos/usePorRevisar';

/** Quién registra el costo real de una entrada con costo estimado (lo valida la base). */
export const puedeValorizar = (p: ProyectoActual) =>
  p.estado === 'activo' && p.permisos.verCostos && (p.permisos.esAdmin || p.permisos.rol === 'compras');

/** Líneas de entrada con costo estimado que aún no tienen costo real (solo quien ve costos). */
export async function lineasPorValorizar(proyectoId: string) {
  const [costos, hechas] = await Promise.all([
    supabase
      .from('movimiento_lineas_costo')
      .select('linea_id, linea:movimiento_lineas(cantidad, unidad, movimiento_id, material:materiales(descripcion), movimiento:movimientos(numero, tipo, fecha))')
      .eq('proyecto_id', proyectoId)
      .eq('costo_estimado', true),
    supabase.from('valorizaciones').select('linea_id').eq('proyecto_id', proyectoId),
  ]);
  if (costos.error) throw costos.error;
  if (hechas.error) throw hechas.error;
  const valorizadas = new Set(hechas.data.map((v) => v.linea_id));
  const lineas = costos.data
    .filter((c) => !valorizadas.has(c.linea_id) && c.linea && ['entrada', 'carga_inicial'].includes(uno(c.linea.movimiento)?.tipo ?? ''))
    .map((c) => {
      const mov = uno(c.linea!.movimiento)!;
      return {
        linea_id: c.linea_id,
        movimiento_id: c.linea!.movimiento_id,
        numero: mov.numero,
        tipo: mov.tipo,
        fecha: mov.fecha,
        descripcion: c.linea!.material?.descripcion ?? '',
        cantidad: Number(c.linea!.cantidad),
        unidad: c.linea!.unidad,
      };
    });
  const anulados = await revertidos([...new Set(lineas.map((l) => l.movimiento_id))]);
  return lineas.filter((l) => !anulados.has(l.movimiento_id)).sort((a, b) => a.fecha.localeCompare(b.fecha));
}
