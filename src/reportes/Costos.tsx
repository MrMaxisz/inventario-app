import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { nombreArchivo, type Columna } from '../lib/excel';
import { fmtUsd } from '../lib/formato';
import { useProyecto } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Llave, Vacio } from '../ui/Estados';
import { BotonExportar, TablaReporte, traerTodo } from './comun';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';

type FilaProyecto = {
  proyecto_id: string; codigo: string; nombre: string; estado: string; presupuesto: number | null;
  recibido: number; consumido: number; trasladado: number; ajustes: number; existencia: number; pct: number | null;
};
type FilaMaterial = {
  material_id: string; codigo: string; descripcion: string; categoria: string;
  recibido: number; consumido: number; trasladado: number; ajustes: number; existencia: number;
};

const n = (x: unknown) => Number(x ?? 0);

/** Costos por proyecto (solo proyectos donde la persona ve costos; lo filtra la base). */
export function RepCostos() {
  const actual = useProyecto();
  const [elegidoId, setElegidoId] = useState(actual.id);
  useCambiosEnVivo(actual.id, ['saldos'], [['reportes', 'costos-proyectos'], ['reportes', actual.id, 'costos-material']]);

  const proyectos = useQuery({
    queryKey: ['reportes', 'costos-proyectos'],
    queryFn: async (): Promise<FilaProyecto[]> => {
      const { data, error } = await supabase.from('v_costos_proyecto').select('*').order('estado').order('codigo');
      if (error) throw error;
      return data.map((p) => ({
        proyecto_id: p.proyecto_id!, codigo: p.codigo!, nombre: p.nombre!, estado: p.estado!,
        presupuesto: p.presupuesto_usd == null ? null : n(p.presupuesto_usd),
        recibido: n(p.recibido_usd), consumido: n(p.consumido_usd), trasladado: n(p.trasladado_usd),
        ajustes: n(p.ajustes_usd), existencia: n(p.existencia_usd),
        pct: p.consumido_pct_presupuesto == null ? null : n(p.consumido_pct_presupuesto),
      }));
    },
  });

  const elegido = proyectos.data?.find((p) => p.proyecto_id === elegidoId) ?? proyectos.data?.[0];
  const materiales = useQuery({
    queryKey: ['reportes', elegido?.proyecto_id, 'costos-material'],
    enabled: !!elegido,
    queryFn: async (): Promise<FilaMaterial[]> => {
      const filas = await traerTodo((d, h) => supabase.from('v_costos_material').select('*').eq('proyecto_id', elegido!.proyecto_id).order('consumido_usd', { ascending: false }).order('codigo').range(d, h));
      return filas.map((m) => ({
        material_id: m.material_id!, codigo: m.codigo!, descripcion: m.descripcion!, categoria: m.categoria!,
        recibido: n(m.recibido_usd), consumido: n(m.consumido_usd), trasladado: n(m.trasladado_usd), ajustes: n(m.ajustes_usd), existencia: n(m.existencia_usd),
      }));
    },
  });

  const colProyectos: Columna<FilaProyecto>[] = [
    { titulo: 'Código', valor: (p) => p.codigo, ancho: 10 },
    { titulo: 'Proyecto', valor: (p) => p.nombre, ancho: 36 },
    { titulo: 'Estado', valor: (p) => (p.estado === 'archivado' ? 'Archivado' : 'Activo'), ancho: 11 },
    { titulo: 'Recibido', valor: (p) => p.recibido, formato: 'usd', ancho: 14 },
    { titulo: 'Consumido', valor: (p) => p.consumido, formato: 'usd', ancho: 14 },
    { titulo: 'Trasladado', valor: (p) => p.trasladado, formato: 'usd', ancho: 14 },
    { titulo: 'Ajustes', valor: (p) => p.ajustes, formato: 'usd', ancho: 12 },
    { titulo: 'En bodega', valor: (p) => p.existencia, formato: 'usd', ancho: 14 },
    { titulo: 'Presupuesto', valor: (p) => p.presupuesto, formato: 'usd', ancho: 14 },
    { titulo: '% del presupuesto', valor: (p) => p.pct, formato: 'pct', ancho: 17 },
  ];
  const colMateriales: Columna<FilaMaterial>[] = [
    { titulo: 'Código', valor: (m) => m.codigo, ancho: 14 },
    { titulo: 'Material', valor: (m) => m.descripcion, ancho: 40 },
    { titulo: 'Categoría', valor: (m) => m.categoria, ancho: 16 },
    { titulo: 'Recibido', valor: (m) => m.recibido, formato: 'usd', ancho: 14 },
    { titulo: 'Consumido', valor: (m) => m.consumido, formato: 'usd', ancho: 14 },
    { titulo: 'Trasladado', valor: (m) => m.trasladado, formato: 'usd', ancho: 14 },
    { titulo: 'Ajustes', valor: (m) => m.ajustes, formato: 'usd', ancho: 12 },
    { titulo: 'En bodega', valor: (m) => m.existencia, formato: 'usd', ancho: 14 },
  ];

  if (proyectos.isPending) return <Cargando />;
  if (proyectos.isError) return <ErrorDeCarga error={proyectos.error} reintentar={() => void proyectos.refetch()} />;
  if (proyectos.data.length === 0) return <Vacio titulo="Sin costos para mostrar">Los costos aparecen en los proyectos donde tienes el permiso «ver costos».</Vacio>;

  const filasMat = materiales.data ?? [];
  const suma = (k: keyof Omit<FilaMaterial, 'material_id' | 'codigo' | 'descripcion' | 'categoria'>) => filasMat.reduce((s, m) => s + m[k], 0);

  return (
    <section className="grid gap-5">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="max-w-2xl text-sm text-tenue"><Llave /> En USD, al costo promedio de cada movimiento. Consumido = salidas a obra menos devoluciones. Toca un proyecto para ver el detalle por material.</p>
          <BotonExportar
            archivo={() => nombreArchivo('costos', elegido?.codigo ?? '')}
            hojas={() => [
              { nombre: 'Por proyecto', columnas: colProyectos, filas: proyectos.data, notas: ['Costos por proyecto (USD)', 'Consumido = salidas a obra menos devoluciones. % del presupuesto = consumido ÷ presupuesto de material.'] },
              ...(elegido ? [{ nombre: `Materiales ${elegido.codigo}`, columnas: colMateriales, filas: filasMat, notas: [`Costos por material · ${elegido.codigo} · ${elegido.nombre} (USD)`] }] : []),
            ]}
          />
        </div>
        <TablaReporte columnas={colProyectos} filas={proyectos.data} clave={(p) => p.proyecto_id} alTocar={(p) => setElegidoId(p.proyecto_id)} seleccion={elegido?.proyecto_id} />
      </div>

      {elegido && (
        <div className="grid gap-3">
          <h2 className="font-semibold">Por material · {elegido.codigo} · {elegido.nombre}</h2>
          {materiales.isPending ? <Cargando /> : materiales.isError ? <ErrorDeCarga error={materiales.error} reintentar={() => void materiales.refetch()} /> : (
            <TablaReporte columnas={colMateriales} filas={filasMat} clave={(m) => m.material_id}
              pie={
                <tr>
                  <td className="px-3 py-2" colSpan={3}>Total</td>
                  {(['recibido', 'consumido', 'trasladado', 'ajustes', 'existencia'] as const).map((k) => (
                    <td key={k} className="num px-3 py-2 text-right font-mono">{fmtUsd(suma(k))}</td>
                  ))}
                </tr>
              } />
          )}
        </div>
      )}
    </section>
  );
}
