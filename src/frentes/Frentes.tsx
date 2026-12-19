import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtCantidad, fmtNumero } from '../lib/formato';
import { mensajeDeError } from '../lib/errores';
import { useEnLinea } from '../lib/useEnLinea';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { puedeEditarFrentes, TIPOS_FRENTE, useEstadoFrentes, useFrentesCompletos, type EstadoFrente, type Frente } from './api';

function AvanceConsumo({ pedido, salido }: { pedido: number; salido: number }) {
  if (pedido <= 0) return <span className="text-xs text-tenue">Sin pedido</span>;
  const porcentaje = 100 * salido / pedido;
  return (
    <div className="flex items-center gap-2">
      <progress className="h-2 w-16 accent-acento" max={100} value={Math.min(100, Math.max(0, porcentaje))} aria-label="Porcentaje de consumo" />
      <span className="num whitespace-nowrap text-xs">{fmtNumero(Math.round(porcentaje * 10) / 10)} %</span>
    </div>
  );
}

function MaterialesFrente({ filas, nombre }: { filas: EstadoFrente[]; nombre: string }) {
  const materiales = filas.filter((fila) => fila.material_id);
  if (materiales.length === 0) {
    return <p className="border-t border-linea px-4 py-3 text-sm text-tenue">Todavía no hay materiales pedidos ni despachados para este frente.</p>;
  }

  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`Materiales de ${nombre}`}>
      <table className="w-full text-left text-sm">
        <thead className="border-y border-linea text-xs text-tenue">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium">Material</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Pedido</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Salido</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Pendiente</th>
            <th scope="col" className="px-4 py-2 font-medium">Consumo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-linea">
          {materiales.map((fila) => {
            const unidad = fila.unidad_base ?? '';
            const pedido = Number(fila.pedido_base);
            const salido = Number(fila.salido_base);
            return (
              <tr key={fila.material_id}>
                <th scope="row" className="min-w-36 px-4 py-2 font-medium">
                  {fila.descripcion} <span className="block font-mono text-xs text-tenue">{fila.codigo}</span>
                </th>
                <td className="num whitespace-nowrap px-3 py-2 text-right">{fmtCantidad(pedido, unidad)}</td>
                <td className="num whitespace-nowrap px-3 py-2 text-right">{fmtCantidad(salido, unidad)}</td>
                <td className="num whitespace-nowrap px-3 py-2 text-right">{fmtCantidad(Number(fila.pendiente_base), unidad)}</td>
                <td className="px-4 py-2"><AvanceConsumo pedido={pedido} salido={salido} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type Edicion = { id?: string; nombre: string; tipo: string; orden: string };

export function Frentes() {
  const proyecto = useProyecto();
  const enLinea = useEnLinea();
  const qc = useQueryClient();
  const puedeEditar = puedeEditarFrentes(proyecto);
  const consulta = useEstadoFrentes(proyecto.id);
  const completos = useFrentesCompletos(proyecto.id);
  useCambiosEnVivo(proyecto.id, ['requisiciones', 'movimientos'], [['frentes', proyecto.id, 'estado']]);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function editar(frente?: Frente) {
    setError(null);
    setEdicion(frente ? { ...frente, orden: String(frente.orden) } : { nombre: '', tipo: 'nivel', orden: '0' });
  }

  async function guardarEnBase(fn: () => PromiseLike<{ error: unknown }>) {
    if (!enLinea || ocupado || !puedeEditar) return;
    setOcupado(true);
    setError(null);
    try {
      const respuesta = await fn();
      if (respuesta.error) throw respuesta.error;
      await qc.invalidateQueries({ queryKey: ['frentes', proyecto.id] });
      setEdicion(null);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  function guardar(e: FormEvent) {
    e.preventDefault();
    if (!edicion) return;
    const nombre = edicion.nombre.trim();
    const orden = Number(edicion.orden);
    if (!nombre || !edicion.orden || !Number.isInteger(orden) || orden < -2147483648 || orden > 2147483647) {
      setError('Escribe un nombre y un número de orden válido.');
      return;
    }
    const datos = { nombre, tipo: edicion.tipo, orden };
    const id = edicion.id;
    void guardarEnBase(() => id
      ? supabase.from('frentes').update(datos).eq('id', id).eq('proyecto_id', proyecto.id).select('id').single()
      : supabase.from('frentes').insert({ ...datos, proyecto_id: proyecto.id }).select('id').single());
  }

  function cambiarActivo(frente: Frente) {
    void guardarEnBase(() => supabase.from('frentes').update({ activo: !frente.activo })
      .eq('id', frente.id).eq('proyecto_id', proyecto.id).select('id').single());
  }

  if (consulta.isPending) return <Cargando />;
  if (consulta.isError) return <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />;

  const idsCompletos = new Set(completos.data?.map((f) => f.frente_id));
  const porFrente = new Map<string, { frente: Frente; filas: EstadoFrente[] }>();
  for (const fila of consulta.data ?? []) {
    const grupo = porFrente.get(fila.frente_id);
    if (grupo) grupo.filas.push(fila);
    else porFrente.set(fila.frente_id, {
      frente: { id: fila.frente_id, nombre: fila.frente, tipo: fila.tipo, activo: fila.activo, orden: fila.orden },
      filas: [fila],
    });
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h1 className="text-2xl font-bold">Niveles y frentes</h1>
          <p className="text-sm text-tenue">Consulta cuánto material se pidió, cuánto salió y cuánto queda pendiente por frente.</p>
        </div>
        {puedeEditar && !edicion && <button type="button" className="boton-principal" disabled={!enLinea || ocupado} onClick={() => editar()}>Agregar frente</button>}
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {completos.isError && <ErrorDeCarga error={completos.error} reintentar={() => void completos.refetch()} />}
      {puedeEditar && !enLinea && <Aviso>Vuelve a conectarte para guardar cambios.</Aviso>}
      {puedeEditar && edicion && (
        <form className="tarjeta grid gap-3 p-4" onSubmit={guardar}>
          <h2 className="font-semibold">{edicion.id ? 'Editar frente' : 'Nuevo frente'}</h2>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_7rem]">
            <label className="grid gap-1">
              <span className="etiqueta">Nombre</span>
              <input className="campo" required autoFocus value={edicion.nombre} placeholder="Ej. Nivel 1"
                disabled={ocupado} onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })} />
            </label>
            <label className="grid gap-1">
              <span className="etiqueta">Tipo</span>
              <select className="campo" value={edicion.tipo} disabled={ocupado} onChange={(e) => setEdicion({ ...edicion, tipo: e.target.value })}>
                {TIPOS_FRENTE.map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="etiqueta">Orden</span>
              <input className="campo" type="number" step={1} required value={edicion.orden} disabled={ocupado}
                onChange={(e) => setEdicion({ ...edicion, orden: e.target.value })} />
            </label>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="boton" disabled={ocupado} onClick={() => { setEdicion(null); setError(null); }}>Cancelar</button>
            <button type="submit" className="boton-principal" disabled={ocupado || !enLinea}>{ocupado ? 'Guardando…' : 'Guardar frente'}</button>
          </div>
        </form>
      )}

      {porFrente.size === 0 && (
        <Vacio titulo="Todavía no hay frentes">
          {puedeEditar
            ? 'Crea el primero con Agregar frente. Luego podrás elegirlo al pedir o entregar material para esa parte de la obra.'
            : 'Cuando el administrador, el supervisor general o el residente cree el primer frente, aquí podrás consultar sus pedidos y salidas.'}
        </Vacio>
      )}
      {[...porFrente.values()].map(({ frente, filas }) => (
        <section key={frente.id} id={'frente-' + frente.id} className="tarjeta min-w-0 scroll-mt-4">
          <div className="flex flex-wrap items-start justify-between gap-3 p-4">
            <div className="min-w-0">
              <h2 className="wrap-break-word font-semibold">{frente.nombre}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tenue">
                <span>{TIPOS_FRENTE.find((t) => t.valor === frente.tipo)?.nombre} · Orden {frente.orden}</span>
                <Pill tipo={frente.activo ? 'ok' : 'neutro'}>{frente.activo ? 'Activo' : 'Inactivo'}</Pill>
                {frente.activo && idsCompletos.has(frente.id) && <Pill tipo="ok">Material completo</Pill>}
              </div>
            </div>
            {puedeEditar && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="boton" disabled={!enLinea || ocupado || !!edicion}
                  aria-label={`Editar ${frente.nombre}`} onClick={() => editar(frente)}>Editar</button>
                <button type="button" className="boton" disabled={!enLinea || ocupado || !!edicion}
                  aria-label={`${frente.activo ? 'Desactivar' : 'Activar'} ${frente.nombre}`}
                  onClick={() => cambiarActivo(frente)}>{frente.activo ? 'Desactivar' : 'Activar'}</button>
              </div>
            )}
          </div>
          <MaterialesFrente filas={filas} nombre={frente.nombre} />
        </section>
      ))}
    </div>
  );
}
