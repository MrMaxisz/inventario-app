import { useQuery } from '@tanstack/react-query';
import { supabase, type Enums } from '../lib/supabase';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import type { ProyectoActual } from '../proyectos/proyecto';
import { Pill } from '../ui/Estados';

export type EstadoRequisicion = Enums['estado_requisicion'];

export const numeroRequisicion = (n: number) => `REQ-${String(n).padStart(4, '0')}`;

const NOMBRE: Record<EstadoRequisicion, string> = {
  borrador: 'Borrador',
  enviada: 'Enviada',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
  comprada: 'Comprada',
  recibida: 'Recibida',
};
export const nombreEstadoRequisicion = (e: EstadoRequisicion) => NOMBRE[e];

export function PillEstadoRequisicion({ estado }: { estado: EstadoRequisicion }) {
  const tipo = estado === 'rechazada' ? 'error' : estado === 'recibida' ? 'ok' : estado === 'enviada' || estado === 'aprobada' ? 'alerta' : 'neutro';
  return <Pill tipo={tipo}>{NOMBRE[estado]}</Pill>;
}

// Quién hace qué (la base vuelve a validar cada paso).
/** Crea, edita en borrador y envía: el residente o supervisor del proyecto. */
/** Crean requisiciones: residente, supervisor general, bodeguero y el administrador. Compras, técnico y lectura no. */
export const puedeCrearRequisicion = (p: ProyectoActual) =>
  p.estado === 'activo' && (p.permisos.esAdmin || p.permisos.rol === 'residente' || p.permisos.rol === 'gerente' || p.permisos.rol === 'bodeguero');
/** Aprueba o rechaza: solo Compras con el permiso «aprobar requisiciones» (ni el supervisor general ni el admin). */
export const puedeDecidirRequisicion = (p: ProyectoActual) => p.estado === 'activo' && p.permisos.aprobarRequisiciones;
/** Registra la orden de compra: el área de compras. */
export const puedeComprarRequisicion = (p: ProyectoActual) => p.estado === 'activo' && p.permisos.rol === 'compras';

/** Estados en los que la persona tiene algo que hacer (para el contador del menú). */
export function estadosPorAtender(p: ProyectoActual): EstadoRequisicion[] {
  const estados: EstadoRequisicion[] = [];
  if (puedeDecidirRequisicion(p)) estados.push('enviada');
  if (puedeComprarRequisicion(p)) estados.push('aprobada');
  return estados;
}

/** Requisiciones que esperan a la persona: por aprobar o por comprar. */
export function useRequisicionesPorAtender(proyecto: ProyectoActual | undefined) {
  const estados = proyecto ? estadosPorAtender(proyecto) : [];
  const activo = estados.length > 0;
  const clave = ['requisiciones', proyecto?.id, 'por-atender', estados.join(',')];
  useCambiosEnVivo(activo ? proyecto!.id : undefined, ['requisiciones'], [clave]);
  return useQuery({
    queryKey: clave,
    enabled: activo,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('requisiciones')
        .select('id', { count: 'exact', head: true })
        .eq('proyecto_id', proyecto!.id)
        .in('estado', estados);
      if (error) throw error;
      return count ?? 0;
    },
  });
}
