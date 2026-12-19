import type { ProyectoActual } from './proyecto';

/** Quién ve la opción «Cerrar proyecto»: quien archiva (supervisor general o admin) y quien deja la bodega en cero. */
export const veCierre = (p: ProyectoActual) =>
  p.permisos.esAdmin || ['gerente', 'bodeguero', 'residente'].includes(p.permisos.rol ?? '');

/** Archivar: supervisor general del proyecto o admin (la base vuelve a validar). */
export const puedeArchivar = (p: ProyectoActual) => p.estado === 'activo' && (p.permisos.esAdmin || p.permisos.rol === 'gerente');
