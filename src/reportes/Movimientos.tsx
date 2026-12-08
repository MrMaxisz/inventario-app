import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fechaExcel, nombreArchivo, type Columna } from '../lib/excel';
import { fmtFecha, fmtNumero, hoySV, nombreTipoMovimiento } from '../lib/formato';
import { useProyecto } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { BotonExportar, TablaReporte, enGrupos, traerTodo } from './comun';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';

type Grupo = 'todos' | 'entradas' | 'salidas' | 'ajustes';
const GRUPOS: { valor: Grupo; nombre: string; tipos?: string[] }[] = [
  { valor: 'todos', nombre: 'Todos' },
  { valor: 'entradas', nombre: 'Entradas', tipos: ['carga_inicial', 'entrada', 'compra_urgente'] },
  { valor: 'salidas', nombre: 'Salidas, devoluciones y traslados', tipos: ['salida', 'devolucion', 'traslado'] },
  { valor: 'ajustes', nombre: 'Ajustes y reversiones', tipos: ['ajuste', 'reversion'] },
];
const DOC: Record<string, string> = { ccf: 'CCF', factura: 'Factura', remision: 'Remisión', ticket: 'Ticket', otro: 'Doc.' };

const inicioDia = (f: string) => `${f}T00:00:00-06:00`;
const finDia = (f: string) => `${f}T23:59:59.999-06:00`;

type Fila = {
  linea_id: string; fecha: string; numero: number; tipo: string; concepto: string; codigo: string; descripcion: string;
  cantidad: number; unidad: string; delta_base: number; unidad_base: string; tercero: string | null; documento: string | null;
  destino: string | null; frente: string | null; registro: string | null; costo: number | null; valor: number | null; estimado: boolean;
};

export function RepMovimientos() {
  const proyecto = useProyecto();
  const verCostos = proyecto.permisos.verCostos;
  const hoy = hoySV();
  // Por omisión, los últimos 30 días.
  const [desde, setDesde] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/El_Salvador' }).format(new Date(Date.now() - 30 * 86_400_000)));
  const [hasta, setHasta] = useState(hoy);
  const [grupo, setGrupo] = useState<Grupo>('todos');
  const tipos = GRUPOS.find((g) => g.valor === grupo)?.tipos;
  useCambiosEnVivo(proyecto.id, ['movimientos'], [['reportes', proyecto.id]]);

  const datos = useQuery({
    queryKey: ['reportes', proyecto.id, 'movimientos', desde, hasta, grupo],
    enabled: !!desde && !!hasta && desde <= hasta,
    queryFn: async (): Promise<Fila[]> => {
      const lineas = await traerTodo((d, h) => {
        let q = supabase
          .from('v_kardex')
          .select('linea_id, fecha, numero, tipo, concepto, codigo, descripcion, cantidad, unidad, delta_base, unidad_base, persona, proveedor, documento_tipo, documento_numero, numero_oc, destino, frente, ubicacion_obra, motivo, registrado_por_nombre')
          .eq('proyecto_id', proyecto.id)
          .gte('fecha', inicioDia(desde))
          .lte('fecha', finDia(hasta));
        if (tipos) q = q.in('tipo', tipos as never);
        return q.order('fecha').order('numero').order('linea_id').range(d, h);
      });
      // Costos (vacío para quien no ve costos: lo filtra la base).
      const costos = new Map<string, { costo: number; valor: number; estimado: boolean }>();
      if (verCostos && lineas.length > 0) {
        for (const ids of enGrupos(lineas.map((l) => l.linea_id!))) {
          const { data, error } = await supabase.from('v_kardex_costo').select('linea_id, costo_unitario_base, valor, costo_estimado, costo_real, ajuste_valorizacion').in('linea_id', ids);
          if (error) throw error;
          for (const c of data) {
            costos.set(c.linea_id!, {
              costo: Number(c.costo_real ?? c.costo_unitario_base),
              valor: Number(c.valor) + Number(c.ajuste_valorizacion ?? 0),
              estimado: !!c.costo_estimado && c.costo_real == null,
            });
          }
        }
      }
      return lineas.map((l) => {
        const c = costos.get(l.linea_id!);
        const doc = l.documento_numero ? `${DOC[l.documento_tipo ?? 'otro'] ?? 'Doc.'} ${l.documento_numero}` : null;
        return {
          linea_id: l.linea_id!, fecha: l.fecha!, numero: l.numero!, tipo: l.tipo!, concepto: l.concepto!,
          codigo: l.codigo!, descripcion: l.descripcion!, cantidad: Number(l.cantidad), unidad: l.unidad!,
          delta_base: Number(l.delta_base), unidad_base: l.unidad_base!,
          tercero: l.proveedor ?? l.persona ?? null,
          documento: [doc, l.numero_oc ? `OC ${l.numero_oc}` : null].filter(Boolean).join(' · ') || null,
          destino: [l.destino, l.ubicacion_obra, l.motivo].filter(Boolean).join(' · ') || null,
          frente: l.frente,
          registro: l.registrado_por_nombre ?? null,
          costo: c?.costo ?? null, valor: c?.valor ?? null, estimado: c?.estimado ?? false,
        };
      });
    },
  });

  const filas = datos.data ?? [];
  const tipoTexto = (f: Fila) => (f.tipo === 'reversion' ? `Reversión de ${nombreTipoMovimiento(f.concepto).toLowerCase()}` : nombreTipoMovimiento(f.tipo));
  const columnas: Columna<Fila>[] = [
    { titulo: 'Fecha', valor: (f) => fechaExcel(f.fecha), formato: 'fechaHora', ancho: 17 },
    { titulo: 'N.º', valor: (f) => f.numero, formato: 'numero', ancho: 7 },
    { titulo: 'Tipo', valor: tipoTexto, ancho: 18 },
    { titulo: 'Código', valor: (f) => f.codigo, ancho: 14 },
    { titulo: 'Material', valor: (f) => f.descripcion, ancho: 36 },
    { titulo: 'Cantidad', valor: (f) => f.cantidad, formato: 'cantidad' },
    { titulo: 'Unidad', valor: (f) => f.unidad, ancho: 8 },
    { titulo: 'Entra (+) / sale (−)', valor: (f) => f.delta_base, formato: 'cantidad', ancho: 18 },
    { titulo: 'Unidad base', valor: (f) => f.unidad_base, ancho: 11 },
    { titulo: 'Proveedor o persona', valor: (f) => f.tercero, ancho: 28 },
    { titulo: 'Documento', valor: (f) => f.documento, ancho: 22 },
    { titulo: 'Frente', valor: (f) => f.frente, ancho: 22 },
    { titulo: 'Destino o motivo', valor: (f) => f.destino, ancho: 30 },
    { titulo: 'Registró', valor: (f) => f.registro, ancho: 18 },
    ...(verCostos ? [
      { titulo: 'Costo por unidad base', valor: (f: Fila) => f.costo, formato: 'costo' as const, ancho: 18 },
      { titulo: 'Valor (USD)', valor: (f: Fila) => f.valor, formato: 'usd' as const, ancho: 14 },
      { titulo: 'Costo estimado', valor: (f: Fila) => (f.estimado ? 'Sí' : null), ancho: 14 },
    ] : []),
  ];
  const movimientos = new Set(filas.map((f) => f.numero)).size;

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1">
            <span className="etiqueta">Desde</span>
            <input type="date" className="campo w-auto" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Hasta</span>
            <input type="date" className="campo w-auto" value={hasta} min={desde || undefined} max={hoy} onChange={(e) => setHasta(e.target.value)} />
          </label>
        </div>
        <BotonExportar
          deshabilitado={filas.length === 0}
          archivo={() => nombreArchivo('movimientos', proyecto.codigo, desde, 'a', hasta)}
          hojas={() => [{
            nombre: 'Movimientos', columnas, filas,
            notas: [`Movimientos · ${proyecto.codigo} · ${proyecto.nombre}`, `Del ${fmtFecha(desde)} al ${fmtFecha(hasta)} · ${GRUPOS.find((g) => g.valor === grupo)!.nombre} · ${movimientos} movimientos, ${filas.length} líneas`],
          }]}
        />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Tipo">
        {GRUPOS.map((g) => (
          <button key={g.valor} className={`chip shrink-0 ${grupo === g.valor ? 'chip-activo' : ''}`} onClick={() => setGrupo(g.valor)}>{g.nombre}</button>
        ))}
      </div>
      {desde > hasta ? <Vacio titulo="Revisa las fechas">«Desde» no puede ser después de «Hasta».</Vacio>
        : datos.isPending ? <Cargando />
          : datos.isError ? <ErrorDeCarga error={datos.error} reintentar={() => void datos.refetch()} />
            : filas.length === 0 ? <Vacio titulo="Sin movimientos en estas fechas">Prueba con un rango más amplio u otro tipo.</Vacio>
              : (
                <>
                  <p className="text-sm text-tenue">{fmtNumero(movimientos)} {movimientos === 1 ? 'movimiento' : 'movimientos'} · {fmtNumero(filas.length)} {filas.length === 1 ? 'línea' : 'líneas'}. Una fila por material.</p>
                  <TablaReporte columnas={columnas} filas={filas} clave={(f) => f.linea_id} />
                </>
              )}
    </section>
  );
}
