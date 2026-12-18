import type { Enums } from '../lib/supabase';
import type { ProyectoActual } from '../proyectos/proyecto';
import { Pill } from '../ui/Estados';

export type EstadoConteo = Enums['estado_conteo'];

export const numeroConteo = (n: number) => `CF-${String(n).padStart(4, '0')}`;

export function PillEstadoConteo({ estado }: { estado: EstadoConteo }) {
  if (estado === 'en_curso') return <Pill tipo="alerta">En curso</Pill>;
  if (estado === 'cancelado') return <Pill tipo="error">Cancelado</Pill>;
  return <Pill tipo="ok">Aplicado</Pill>;
}

/** Bodeguero, residente o admin de una obra activa: inicia el conteo y cuenta. */
export const puedeContar = (p: ProyectoActual) => p.estado === 'activo' && p.permisos.bodega;

/** Aplicar el conteo es un ajuste: requiere el permiso «ajustes» (o ser admin). */
export const puedeAplicarConteo = (p: ProyectoActual) => p.estado === 'activo' && (p.permisos.esAdmin || p.permisos.ajustes);

export const alcanceConteo = (categorias: string[] | null) =>
  !categorias || categorias.length === 0 ? 'Toda la bodega' : categorias.join(', ');
