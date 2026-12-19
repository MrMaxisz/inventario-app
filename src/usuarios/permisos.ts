import type { RolProyecto, Tablas } from '../lib/supabase';
import type { Permisos } from '../proyectos/proyecto';

/** Roles por proyecto, en el orden en que se muestran, con lo que hace cada uno. */
export const ROLES: { valor: RolProyecto; nombre: string; detalle: string }[] = [
  { valor: 'residente', nombre: 'Residente', detalle: 'Encargado de la obra: registra entradas y salidas y pide material a Compras' },
  { valor: 'residente_suplente', nombre: 'Residente suplente', detalle: 'Cubre al Residente cuando hace falta: los mismos permisos, sin ser el encargado' },
  { valor: 'supervisor', nombre: 'Supervisor', detalle: 'Supervisa en campo con los permisos del Residente, sin ser el encargado' },
  { valor: 'jefe_bodega', nombre: 'Jefe de bodega', detalle: 'Manda en la bodega: lo del Bodeguero, y además aprueba compras urgentes; trae activados los ajustes para aplicar conteos' },
  { valor: 'bodeguero', nombre: 'Bodeguero', detalle: 'Registra entradas, salidas y préstamos y pide material a Compras' },
  { valor: 'gerente', nombre: 'Supervisor general', detalle: 'Revisa entradas con diferencias, aprueba compras urgentes y pide material a Compras' },
  { valor: 'compras', nombre: 'Compras', detalle: 'Aprueba requisiciones, registra la compra y revisa entradas con diferencias' },
  { valor: 'tecnico', nombre: 'Técnico', detalle: 'Consulta existencias; puede registrar compras urgentes' },
  { valor: 'auxiliar', nombre: 'Auxiliar', detalle: 'Como el Técnico: consulta existencias y pide herramientas; puede registrar compras urgentes' },
  { valor: 'transporte', nombre: 'Transporte', detalle: 'Ve qué hay que recoger y marca la recolección' },
  { valor: 'lectura', nombre: 'Solo lectura', detalle: 'Solo consulta' },
];

export type ClavePermiso = 'ver_costos' | 'compras_urgentes' | 'ajustes' | 'aprobar_requisiciones' | 'exportar';

/**
 * Los cinco permisos. «roles» son los que la base acepta (si no, la base rechaza
 * el cambio); «porDefecto» es lo que la app propone al elegir el rol.
 */
export const PERMISOS: { clave: ClavePermiso; nombre: string; detalle: string; roles?: RolProyecto[]; porDefecto: RolProyecto[] }[] = [
  { clave: 'ver_costos', nombre: 'Ver costos', detalle: 'Montos, costo promedio, presupuesto, imprevistos e historial de precios pagados', porDefecto: ['compras', 'gerente'] },
  { clave: 'compras_urgentes', nombre: 'Compras urgentes', detalle: 'Registrar compras en ferretería', roles: ['compras', 'gerente', 'jefe_bodega', 'bodeguero', 'residente', 'residente_suplente', 'supervisor', 'tecnico', 'auxiliar'], porDefecto: ['gerente', 'jefe_bodega', 'bodeguero', 'residente', 'residente_suplente', 'supervisor'] },
  { clave: 'ajustes', nombre: 'Ajustes y reversiones', detalle: 'Corregir existencias y revertir movimientos', roles: ['gerente', 'jefe_bodega', 'bodeguero', 'residente', 'residente_suplente', 'supervisor'], porDefecto: ['gerente', 'jefe_bodega', 'bodeguero'] },
  { clave: 'aprobar_requisiciones', nombre: 'Aprobar requisiciones', detalle: 'Solo el rol Compras', roles: ['compras'], porDefecto: ['compras'] },
  { clave: 'exportar', nombre: 'Exportar a Excel', detalle: 'Descargar reportes', porDefecto: ['compras', 'gerente'] },
];

export type Asignacion = { rol: RolProyecto } & Record<ClavePermiso, boolean>;

export const permitido = (clave: ClavePermiso, rol: RolProyecto) => {
  const p = PERMISOS.find((x) => x.clave === clave)!;
  return rol !== 'transporte' && (!p.roles || p.roles.includes(rol));
};

/** Permisos que la app propone para un rol. */
export function asignacionPorDefecto(rol: RolProyecto): Asignacion {
  const a = { rol } as Asignacion;
  for (const p of PERMISOS) a[p.clave] = p.porDefecto.includes(rol);
  return a;
}

/** Quita los permisos que el rol no admite (por si acaso; la base también lo exige). */
export function limpiar(a: Asignacion): Asignacion {
  const r = { ...a };
  for (const p of PERMISOS) r[p.clave] = a[p.clave] && permitido(p.clave, a.rol);
  return r;
}

export const deFila = (m: Tablas['proyecto_miembros']['Row']): Asignacion => ({
  rol: m.rol, ver_costos: m.ver_costos, compras_urgentes: m.compras_urgentes, ajustes: m.ajustes,
  aprobar_requisiciones: m.aprobar_requisiciones, exportar: m.exportar,
});

export const iguales = (a: Asignacion, b: Asignacion) => a.rol === b.rol && PERMISOS.every((p) => a[p.clave] === b[p.clave]);

/** Nombres cortos de los permisos activos, para listas. */
export const permisosActivos = (a: Asignacion) => PERMISOS.filter((p) => a[p.clave]).map((p) => p.nombre);

type AccesoProyecto = Pick<Permisos, 'esAdmin' | 'rol' | 'verCostos'>;

export const puedeVerExpediente = (p: AccesoProyecto) => p.esAdmin || (p.rol !== null && p.rol !== 'transporte');
export const puedeSubirExpediente = (p: AccesoProyecto) =>
  p.esAdmin || ['residente', 'gerente', 'compras'].includes(p.rol ?? '');

export const puedeEditarImprevistos = (p: AccesoProyecto) =>
  p.esAdmin || (p.verCostos && (p.rol === 'residente' || p.rol === 'gerente'));
export const puedeCerrarImprevistos = (p: AccesoProyecto) =>
  p.esAdmin || (p.verCostos && p.rol === 'gerente');

export const puedeVerPreciosPagados = (esAdmin: boolean, asignaciones: { ver_costos: boolean }[]) =>
  esAdmin || asignaciones.some((a) => a.ver_costos);
