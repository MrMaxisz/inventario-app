import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { nombreArchivo, type Columna } from '../lib/excel';
import { fmtFecha, fmtNumero } from '../lib/formato';
import { useProyecto } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { BotonExportar, TablaReporte, traerTodo } from './comun';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';

export type ProyectoLista = { id: string; codigo: string; nombre: string; estado: 'activo' | 'archivado'; archivado_en: string | null };

/** Proyectos que la persona puede ver, incluidos los archivados. */
export function useProyectosVisibles() {
  return useQuery({
    queryKey: ['reportes', 'proyectos'],
    queryFn: async (): Promise<ProyectoLista[]> => {
      const { data, error } = await supabase.from('proyectos').select('id, codigo, nombre, estado, archivado_en').order('estado').order('codigo');
      if (error) throw error;
      return data;
    },
  });
}

export function SelectorProyecto({ valor, cambiar, proyectos }: { valor: string; cambiar: (id: string) => void; proyectos: ProyectoLista[] }) {
  return (
    <label className="grid gap-1">
      <span className="etiqueta">Proyecto</span>
      <select className="campo w-auto max-w-full" value={valor} onChange={(e) => cambiar(e.target.value)}>
        {proyectos.map((p) => (
          <option key={p.id} value={p.id}>{p.codigo} · {p.nombre}{p.estado === 'archivado' ? ' (archivado)' : ''}</option>
        ))}
      </select>
    </label>
  );
}

type Fila = {
  material_id: string; codigo: string; descripcion: string; categoria: string; unidad_base: string;
  recibido: number; consumido: number; trasladado: number; ajustes: number; existencia: number;
};

export function RepConsumo() {
  const actual = useProyecto();
  const proyectos = useProyectosVisibles();
  const [proyectoId, setProyectoId] = useState(actual.id);
  const elegido = proyectos.data?.find((p) => p.id === proyectoId);
  useCambiosEnVivo(proyectoId, ['saldos'], [['reportes', proyectoId, 'consumo']]);

  const datos = useQuery({
    queryKey: ['reportes', proyectoId, 'consumo'],
    queryFn: async (): Promise<Fila[]> => {
      const filas = await traerTodo((d, h) => supabase.from('v_consumo_material').select('*').eq('proyecto_id', proyectoId).order('codigo').range(d, h));
      return filas.map((f) => ({
        material_id: f.material_id!, codigo: f.codigo!, descripcion: f.descripcion!, categoria: f.categoria!, unidad_base: f.unidad_base!,
        recibido: Number(f.recibido ?? 0), consumido: Number(f.consumido ?? 0), trasladado: Number(f.trasladado ?? 0),
        ajustes: Number(f.ajustes ?? 0), existencia: Number(f.existencia ?? 0),
      }));
    },
  });

  const filas = datos.data ?? [];
  const columnas: Columna<Fila>[] = [
    { titulo: 'Código', valor: (f) => f.codigo, ancho: 14 },
    { titulo: 'Material', valor: (f) => f.descripcion, ancho: 40 },
    { titulo: 'Categoría', valor: (f) => f.categoria, ancho: 16 },
    { titulo: 'Unidad', valor: (f) => f.unidad_base, ancho: 8 },
    { titulo: 'Recibido', valor: (f) => f.recibido, formato: 'cantidad' },
    { titulo: 'Consumido', valor: (f) => f.consumido, formato: 'cantidad', ancho: 12 },
    { titulo: 'Trasladado', valor: (f) => f.trasladado, formato: 'cantidad', ancho: 12 },
    { titulo: 'Ajustes', valor: (f) => f.ajustes, formato: 'cantidad' },
    { titulo: 'Existencia', valor: (f) => f.existencia, formato: 'cantidad', ancho: 12 },
  ];

  if (proyectos.isPending) return <Cargando />;
  if (proyectos.isError) return <ErrorDeCarga error={proyectos.error} reintentar={() => void proyectos.refetch()} />;

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SelectorProyecto valor={proyectoId} cambiar={setProyectoId} proyectos={proyectos.data} />
        <BotonExportar
          deshabilitado={filas.length === 0}
          archivo={() => nombreArchivo('consumo', elegido?.codigo ?? 'proyecto')}
          hojas={() => [{
            nombre: 'Consumo', columnas, filas,
            notas: [
              `Consumo por material · ${elegido?.codigo} · ${elegido?.nombre}${elegido?.estado === 'archivado' ? ` · archivado el ${fmtFecha(elegido.archivado_en)}` : ''}`,
              'Cantidades en unidad base. Consumido = salidas a obra menos devoluciones. Existencia = recibido − consumido − trasladado + ajustes.',
            ],
          }]}
        />
      </div>
      {elegido && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-tenue">
          {elegido.estado === 'archivado' ? <><Pill>Archivado</Pill> Cerrado el {fmtFecha(elegido.archivado_en)}: este es su consumo final.</> : <><Pill tipo="ok">Activo</Pill> Consumo hasta hoy.</>}
          {' '}Consumido = salidas a obra menos devoluciones. Cantidades en unidad base.
        </p>
      )}
      {datos.isPending ? <Cargando /> : datos.isError ? <ErrorDeCarga error={datos.error} reintentar={() => void datos.refetch()} /> : filas.length === 0 ? (
        <Vacio titulo="Este proyecto no tiene movimientos" />
      ) : (
        <>
          <p className="text-sm text-tenue">{fmtNumero(filas.length)} materiales con movimientos.</p>
          <TablaReporte columnas={columnas} filas={filas} clave={(f) => f.material_id} />
        </>
      )}
    </section>
  );
}
