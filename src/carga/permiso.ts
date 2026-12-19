import type { ProyectoActual } from '../proyectos/proyecto';

/** Quién hace la carga inicial: admin, o supervisor general, bodeguero o residente del proyecto activo (la base vuelve a validar). */
export const puedeCargarInicial = (p: ProyectoActual) =>
  p.estado === 'activo' && (p.permisos.esAdmin || p.permisos.rol === 'gerente' || p.permisos.rol === 'bodeguero' || p.permisos.rol === 'residente');
