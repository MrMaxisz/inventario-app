import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type { Columna } from '../lib/excel';
import { nombreArchivo } from '../lib/excel';
import { fmtUsd } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useProyecto } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { BotonExportar, TablaReporte, traerTodo } from './comun';

type Fila = {
  material_id: string; codigo: string; descripcion: string; categoria: string; unidad_base: string;
  cantidad: number; stock_minimo: number; bajo_minimo: boolean; costo_promedio: number | null; valor: number | null;
};

export function RepExistencias() {
  const proyecto = useProyecto();
  const verCostos = proyecto.permisos.verCostos;
  const [agotados, setAgotados] = useState(false);
  const [soloBajo, setSoloBajo] = useState(false);
  const clave = ['reportes', proyecto.id, 'existencias'];
  useCambiosEnVivo(proyecto.id, ['saldos'], [clave]);

  const datos = useQuery({
    queryKey: clave,
    queryFn: async (): Promise<Fila[]> => {
      const [ex, val] = await Promise.all([
        traerTodo((d, h) => supabase.from('v_existencias').select('*').eq('proyecto_id', proyecto.id).order('codigo').range(d, h)),
        // Vacío para quien no ve costos: lo filtra la base.
        traerTodo((d, h) => supabase.from('v_existencias_valor').select('*').eq('proyecto_id', proyecto.id).range(d, h)),
      ]);
      const valores = new Map(val.map((v) => [v.material_id, v]));
      return ex.map((e) => {
        const v = valores.get(e.material_id);
        return {
          material_id: e.material_id!, codigo: e.codigo!, descripcion: e.descripcion!, categoria: e.categoria!, unidad_base: e.unidad_base!,
          cantidad: Number(e.cantidad ?? 0), stock_minimo: Number(e.stock_minimo ?? 0), bajo_minimo: !!e.bajo_minimo,
          costo_promedio: v ? Number(v.costo_promedio) : null, valor: v ? Number(v.valor) : null,
        };
      });
    },
  });

  const filas = useMemo(
    () => (datos.data ?? []).filter((f) => (agotados || soloBajo || f.cantidad > 0) && (!soloBajo || f.bajo_minimo)),
    [datos.data, agotados, soloBajo],
  );
  const total = filas.reduce((s, f) => s + (f.valor ?? 0), 0);

  const columnas: Columna<Fila>[] = [
    { titulo: 'Código', valor: (f) => f.codigo, ancho: 14 },
    { titulo: 'Material', valor: (f) => f.descripcion, ancho: 40 },
    { titulo: 'Categoría', valor: (f) => f.categoria, ancho: 16 },
    { titulo: 'Existencia', valor: (f) => f.cantidad, formato: 'cantidad' },
    { titulo: 'Unidad', valor: (f) => f.unidad_base, ancho: 8 },
    { titulo: 'Mínimo', valor: (f) => f.stock_minimo || null, formato: 'cantidad' },
    { titulo: 'Bajo mínimo', valor: (f) => (f.bajo_minimo ? 'Sí' : null), ancho: 12 },
    ...(verCostos ? [
      { titulo: 'Costo promedio', valor: (f: Fila) => f.costo_promedio, formato: 'costo' as const, ancho: 15 },
      { titulo: 'Valor (USD)', valor: (f: Fila) => f.valor, formato: 'usd' as const, ancho: 14 },
    ] : []),
  ];

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtros">
          <button className={`chip ${soloBajo ? 'chip-activo' : ''}`} onClick={() => setSoloBajo((v) => !v)}>Solo bajo mínimo</button>
          <button className={`chip ${agotados ? 'chip-activo' : ''}`} onClick={() => setAgotados((v) => !v)}>Incluir agotados</button>
        </div>
        <BotonExportar
          deshabilitado={!datos.data || filas.length === 0}
          archivo={() => nombreArchivo('existencias', proyecto.codigo)}
          hojas={() => [{
            nombre: 'Existencias', columnas, filas,
            notas: [`Existencias · ${proyecto.codigo} · ${proyecto.nombre}`, `Generado el ${new Date().toLocaleString('es-SV', { timeZone: 'America/El_Salvador' })}${soloBajo ? ' · solo bajo mínimo' : ''}`],
          }]}
        />
      </div>
      {datos.isPending ? <Cargando /> : datos.isError ? <ErrorDeCarga error={datos.error} reintentar={() => void datos.refetch()} /> : filas.length === 0 ? (
        <Vacio titulo="Sin materiales con este filtro" />
      ) : (
        <TablaReporte columnas={columnas} filas={filas} clave={(f) => f.material_id}
          pie={verCostos ? <tr><td className="px-3 py-2" colSpan={columnas.length - 1}>Total · {filas.length} materiales</td><td className="num px-3 py-2 text-right font-mono">{fmtUsd(total)}</td></tr> : undefined} />
      )}
    </section>
  );
}
