import { Link } from 'react-router';
import { useMenu } from './useMenu';
import type { ProyectoActual } from '../proyectos/proyecto';
import { puedeCrearRequisicion } from '../requisiciones/comun';
import { puedeCargarInicial } from '../carga/permiso';

type Accion = { ruta: string; nombre: string; detalle: string };

/** Acciones de registro que la persona tiene permitidas (solo las ya construidas). */
export function accionesRegistro(p: ProyectoActual): Accion[] {
  if (p.estado !== 'activo') return [];
  const acciones: Accion[] = [];
  if (p.permisos.bodega) {
    acciones.push(
      { ruta: 'registrar/entrada', nombre: 'Entrada de material', detalle: 'Con proveedor, factura u OC y foto' },
      { ruta: 'registrar/salida?tipo=salida', nombre: 'Salida a obra', detalle: 'Quién retira, para qué y dónde' },
      { ruta: 'registrar/salida?tipo=devolucion', nombre: 'Devolución de obra', detalle: 'Material que regresa a bodega' },
      { ruta: 'registrar/salida?tipo=traslado', nombre: 'Traslado de sobrante', detalle: 'A la bodega de la empresa u otro proyecto' },
    );
  }
  if (puedeCrearRequisicion(p)) acciones.push({ ruta: 'requisiciones/nueva', nombre: 'Requisición a Compras', detalle: 'Pedir material para la obra' });
  if (p.permisos.comprasUrgentes) acciones.push({ ruta: 'registrar/compra-urgente', nombre: 'Compra urgente', detalle: 'Compra de emergencia en ferretería, con recibo' });
  if (p.permisos.ajustes) acciones.push({ ruta: 'registrar/salida?tipo=ajuste', nombre: 'Ajuste de inventario', detalle: 'Por conteo, merma o faltante, con motivo' });
  if (puedeCargarInicial(p)) acciones.push({ ruta: 'registrar/carga-inicial', nombre: 'Carga inicial desde Excel', detalle: 'Subir lo que ya hay en bodega con la plantilla' });
  return acciones;
}

/** Botón «＋ Registrar» con un menú de acciones. En celular el menú se abre hacia arriba. */
export function MenuRegistrar({ proyecto, variante }: { proyecto: ProyectoActual; variante: 'lateral' | 'barra' }) {
  const { abierto, setAbierto, caja } = useMenu<HTMLDivElement>();
  const acciones = accionesRegistro(proyecto);

  if (acciones.length === 0) return null;

  return (
    <div ref={caja} className="relative">
      {variante === 'lateral' ? (
        <button type="button" className="boton-principal mb-2 w-full" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
          ＋ Registrar
        </button>
      ) : (
        <button type="button" className="grid w-full justify-items-center gap-0.5 py-1.5 text-xs font-semibold text-tinta" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
          <span className="grid h-7 w-7 place-items-center rounded-full bg-acento text-lg leading-none" aria-hidden="true">＋</span>
          Registrar
        </button>
      )}
      {abierto && (
        <ul
          className={`tarjeta absolute z-40 grid w-64 gap-0.5 p-1 shadow-lg ${
            variante === 'lateral' ? 'left-0 top-full' : 'bottom-full left-1/2 mb-2 -translate-x-1/2'
          }`}
        >
          {acciones.map((a) => (
            <li key={a.ruta}>
              <Link to={a.ruta} className="grid gap-0.5 rounded-md px-3 py-2 hover:bg-suave">
                <span className="font-semibold">{a.nombre}</span>
                <span className="text-xs text-tenue">{a.detalle}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
