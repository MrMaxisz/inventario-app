import { useState } from 'react';
import { Link } from 'react-router';
import { useQueries, useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtCantidad, fmtNumero, fmtUsd, hoySV } from '../lib/formato';
import { BarraSuperior } from '../layout/BarraSuperior';
import { Cargando, ErrorDeCarga, Llave, Pill, Vacio } from '../ui/Estados';

/**
 * Vista de gerencia: todas las obras activas de la persona en una sola pantalla.
 * Las reglas de la base filtran cada consulta: solo salen sus proyectos, y los
 * montos solo donde tiene «ver costos».
 */
export function TodasLasObras() {
  const resumen = useQuery({
    queryKey: ['todas-las-obras', 'resumen'],
    queryFn: async () => {
      const [proyectos, costos, bajos, requisiciones, urgentes] = await Promise.all([
        supabase.from('proyectos').select('id, codigo, nombre').eq('estado', 'activo').order('codigo'),
        supabase.from('v_costos_proyecto').select('proyecto_id, existencia_usd, consumido_usd, presupuesto_usd, consumido_pct_presupuesto'),
        supabase.from('v_existencias').select('proyecto_id').eq('bajo_minimo', true),
        supabase.from('requisiciones').select('proyecto_id').eq('estado', 'enviada'),
        supabase.from('compras_urgentes').select('proyecto_id').eq('estado', 'pendiente'),
      ]);
      for (const r of [proyectos, costos, bajos, requisiciones, urgentes]) if (r.error) throw r.error;
      const contar = (filas: { proyecto_id: string | null }[]) => {
        const m = new Map<string, number>();
        for (const f of filas) if (f.proyecto_id) m.set(f.proyecto_id, (m.get(f.proyecto_id) ?? 0) + 1);
        return m;
      };
      const nBajos = contar(bajos.data!);
      const nReq = contar(requisiciones.data!);
      const nUrg = contar(urgentes.data!);
      const costoDe = new Map(costos.data!.map((c) => [c.proyecto_id, c]));
      return proyectos.data!.map((p) => ({
        ...p,
        bajoMinimo: nBajos.get(p.id) ?? 0,
        porAprobar: nReq.get(p.id) ?? 0,
        urgentes: nUrg.get(p.id) ?? 0,
        costos: costoDe.get(p.id) ?? null,
      }));
    },
  });

  const obras = resumen.data ?? [];
  const conCostos = obras.some((o) => o.costos);
  const total = (f: (o: (typeof obras)[number]) => number | null | undefined) => obras.reduce((s, o) => s + Number(f(o) ?? 0), 0);

  return (
    <div className="min-h-dvh">
      <BarraSuperior />
      <main id="contenido" className="mx-auto grid max-w-6xl gap-6 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="grid gap-1">
          <Link to="/" className="text-sm text-tenue hover:text-tinta">← Mis proyectos</Link>
          <h1 className="text-2xl font-bold">Todas las obras</h1>
          <p className="text-sm text-tenue">Los proyectos activos en los que estás, lado a lado. Se ven los montos solo de las obras donde tienes «ver costos».</p>
        </div>

        <BuscarMaterial obras={obras.map((o) => ({ id: o.id, codigo: o.codigo }))} />

        <section className="grid gap-2">
          <h2 className="font-semibold">Resumen por obra</h2>
          {resumen.isPending ? <Cargando /> : resumen.isError ? (
            <ErrorDeCarga error={resumen.error} reintentar={() => void resumen.refetch()} />
          ) : obras.length === 0 ? (
            <Vacio titulo="No tienes obras activas">Cuando te asignen a un proyecto, aparecerá aquí.</Vacio>
          ) : (
            <>
              <ul className="grid gap-2 md:hidden">
                {obras.map((o) => (
                  <li key={o.id}>
                    <Link to={`/p/${o.id}/inicio`} className="tarjeta grid gap-1.5 p-3 hover:border-tinta">
                      <span className="font-semibold leading-tight"><span className="font-mono text-xs font-normal text-tenue">{o.codigo}</span> {o.nombre}</span>
                      <span className="flex flex-wrap gap-1.5 text-xs">
                        <Pill tipo={o.bajoMinimo ? 'alerta' : undefined}>{o.bajoMinimo} bajo mínimo</Pill>
                        <Pill tipo={o.porAprobar ? 'alerta' : undefined}>{o.porAprobar} por aprobar</Pill>
                        <Pill tipo={o.urgentes ? 'alerta' : undefined}>{o.urgentes} urgentes pendientes</Pill>
                      </span>
                      {o.costos && (
                        <span className="grid grid-cols-2 gap-x-3 text-sm">
                          <span className="text-tenue">En bodega <Llave /></span><b className="num text-right">{fmtUsd(o.costos.existencia_usd)}</b>
                          <span className="text-tenue">Consumido <Llave /></span><b className="num text-right">{fmtUsd(o.costos.consumido_usd)}</b>
                          <span className="text-tenue">Del presupuesto</span><b className="num text-right">{o.costos.consumido_pct_presupuesto == null ? 'Sin presupuesto' : `${fmtNumero(Number(o.costos.consumido_pct_presupuesto))} %`}</b>
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="tarjeta tabla-desliza hidden overflow-x-auto md:block">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-tenue">
                    <tr className="border-b border-linea">
                      <th className="px-3 py-2 font-medium">Obra</th>
                      <th className="px-3 py-2 text-right font-medium">Bajo mínimo</th>
                      <th className="px-3 py-2 text-right font-medium">Requisiciones por aprobar</th>
                      <th className="px-3 py-2 text-right font-medium">Compras urgentes pendientes</th>
                      {conCostos && <>
                        <th className="px-3 py-2 text-right font-medium">En bodega <Llave /></th>
                        <th className="px-3 py-2 text-right font-medium">Consumido <Llave /></th>
                        <th className="px-3 py-2 text-right font-medium">Presupuesto <Llave /></th>
                        <th className="px-3 py-2 text-right font-medium">% consumido</th>
                      </>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-linea">
                    {obras.map((o) => (
                      <tr key={o.id}>
                        <td className="px-3 py-2"><Link to={`/p/${o.id}/inicio`} className="font-medium hover:underline"><span className="font-mono text-xs text-tenue">{o.codigo}</span> {o.nombre}</Link></td>
                        <td className={`num px-3 py-2 text-right ${o.bajoMinimo ? 'font-semibold text-alerta' : ''}`}>{o.bajoMinimo}</td>
                        <td className={`num px-3 py-2 text-right ${o.porAprobar ? 'font-semibold text-alerta' : ''}`}>{o.porAprobar}</td>
                        <td className={`num px-3 py-2 text-right ${o.urgentes ? 'font-semibold text-alerta' : ''}`}>{o.urgentes}</td>
                        {conCostos && (o.costos ? <>
                          <td className="num px-3 py-2 text-right">{fmtUsd(o.costos.existencia_usd)}</td>
                          <td className="num px-3 py-2 text-right">{fmtUsd(o.costos.consumido_usd)}</td>
                          <td className="num px-3 py-2 text-right">{o.costos.presupuesto_usd ? fmtUsd(o.costos.presupuesto_usd) : '—'}</td>
                          <td className="num px-3 py-2 text-right">{o.costos.consumido_pct_presupuesto == null ? '—' : `${fmtNumero(Number(o.costos.consumido_pct_presupuesto))} %`}</td>
                        </> : <td colSpan={4} className="px-3 py-2 text-right text-xs text-tenue">Sin permiso de ver costos</td>)}
                      </tr>
                    ))}
                  </tbody>
                  {conCostos && obras.length > 1 && (
                    <tfoot className="border-t border-linea font-semibold">
                      <tr>
                        <td className="px-3 py-2">Total</td>
                        <td className="num px-3 py-2 text-right">{total((o) => o.bajoMinimo)}</td>
                        <td className="num px-3 py-2 text-right">{total((o) => o.porAprobar)}</td>
                        <td className="num px-3 py-2 text-right">{total((o) => o.urgentes)}</td>
                        <td className="num px-3 py-2 text-right">{fmtUsd(total((o) => o.costos?.existencia_usd))}</td>
                        <td className="num px-3 py-2 text-right">{fmtUsd(total((o) => o.costos?.consumido_usd))}</td>
                        <td className="num px-3 py-2 text-right">{fmtUsd(total((o) => o.costos?.presupuesto_usd))}</td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
              {conCostos && <p className="text-xs text-tenue"><Llave /> El total suma solo las obras donde ves costos.</p>}
            </>
          )}
        </section>

        {obras.length > 0 && <IndicadoresPorObra obras={obras.map((o) => ({ id: o.id, codigo: o.codigo, nombre: o.nombre }))} />}
      </main>
    </div>
  );
}

// ------------------------------------------------------------------ buscador

/** Quita los caracteres que el filtro de PostgREST usa como separadores. */
const limpiar = (t: string) => t.replace(/[,()*%\\]/g, ' ').trim();

function BuscarMaterial({ obras }: { obras: { id: string; codigo: string }[] }) {
  const [texto, setTexto] = useState('');
  const buscado = limpiar(texto);
  const ids = obras.map((o) => o.id);
  const codigoDe = new Map(obras.map((o) => [o.id, o.codigo]));

  const resultado = useQuery({
    queryKey: ['todas-las-obras', 'material', buscado, ids],
    enabled: buscado.length >= 2 && ids.length > 0,
    queryFn: async () => {
      const ex = await supabase.from('v_existencias')
        .select('proyecto_id, material_id, codigo, descripcion, unidad_base, cantidad, stock_minimo, bajo_minimo')
        .in('proyecto_id', ids)
        .or(`codigo.ilike.*${buscado}*,descripcion.ilike.*${buscado}*`)
        .order('descripcion')
        .limit(300);
      if (ex.error) throw ex.error;
      const materiales = [...new Set(ex.data.map((e) => e.material_id!))];
      // Vacío donde no se ven costos.
      const val = materiales.length
        ? await supabase.from('v_existencias_valor').select('proyecto_id, material_id, valor').in('material_id', materiales).in('proyecto_id', ids)
        : { data: [], error: null };
      if (val.error) throw val.error;
      const valorDe = new Map(val.data.map((v) => [`${v.proyecto_id}:${v.material_id}`, Number(v.valor)]));
      const grupos = new Map<string, { id: string; codigo: string; descripcion: string; unidad: string; total: number; obras: { proyecto: string; cantidad: number; minimo: number; bajo: boolean; valor: number | null }[] }>();
      for (const e of ex.data) {
        const g = grupos.get(e.material_id!) ?? { id: e.material_id!, codigo: e.codigo!, descripcion: e.descripcion!, unidad: e.unidad_base!, total: 0, obras: [] };
        g.total += Number(e.cantidad ?? 0);
        g.obras.push({
          proyecto: e.proyecto_id!, cantidad: Number(e.cantidad ?? 0), minimo: Number(e.stock_minimo ?? 0), bajo: !!e.bajo_minimo,
          valor: valorDe.get(`${e.proyecto_id}:${e.material_id}`) ?? null,
        });
        grupos.set(e.material_id!, g);
      }
      return [...grupos.values()].slice(0, 30);
    },
  });

  return (
    <section className="grid gap-2">
      <h2 className="font-semibold">¿Dónde hay?</h2>
      <p className="text-sm text-tenue">Busca un material para ver cuánto hay en cada obra. Sirve para pedir un traslado antes de comprar.</p>
      <div className="relative max-w-md">
        <input className="campo pr-11" enterKeyHint="search" autoComplete="off" placeholder="Material o código, p. ej. «THHN 12»"
          aria-label="Buscar material en todas las obras" value={texto} onChange={(e) => setTexto(e.target.value)} />
        {texto && (
          <button type="button" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-tenue hover:text-tinta" aria-label="Limpiar búsqueda" onClick={() => setTexto('')}>
            <span aria-hidden="true" className="text-lg leading-none">×</span>
          </button>
        )}
      </div>
      {buscado.length < 2 ? null : resultado.isPending ? <Cargando /> : resultado.isError ? (
        <ErrorDeCarga error={resultado.error} reintentar={() => void resultado.refetch()} />
      ) : resultado.data.length === 0 ? (
        <Vacio titulo="Ninguna obra tiene ese material">Prueba con otra palabra o con el código.</Vacio>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {resultado.data.map((m) => (
            <li key={m.id} className="tarjeta grid gap-2 p-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 font-semibold leading-tight">{m.descripcion}</span>
                <span className="num shrink-0 font-mono text-sm">{fmtCantidad(m.total, m.unidad)}</span>
              </div>
              <span className="font-mono text-xs text-tenue">{m.codigo} · total en tus obras</span>
              <ul className="divide-y divide-linea border-t border-linea text-sm">
                {m.obras.map((o) => (
                  <li key={o.proyecto}>
                    <Link to={`/p/${o.proyecto}/inventario/${m.id}`} className="flex items-center justify-between gap-3 py-1.5 hover:underline">
                      <span className="font-mono text-xs">{codigoDe.get(o.proyecto)}</span>
                      <span className="flex items-center gap-2">
                        {o.bajo && <Pill tipo="alerta">Bajo mínimo</Pill>}
                        {o.valor != null && <span className="num text-xs text-tenue">{fmtUsd(o.valor)}</span>}
                        <b className="num font-mono">{fmtCantidad(o.cantidad, m.unidad)}</b>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ------------------------------------------------------------- indicadores

type Formato = 'pct' | 'horas';
const COMPARADOS: { area: string; clave: string; nombre: string; formato: Formato; mejor: string }[] = [
  { area: 'compras', clave: 'horas_aprobacion', nombre: 'Tiempo de aprobación', formato: 'horas', mejor: 'menos es mejor' },
  { area: 'compras', clave: 'pct_a_tiempo', nombre: 'Entregas a tiempo', formato: 'pct', mejor: 'más es mejor' },
  { area: 'bodega', clave: 'pct_recepcion_exacta', nombre: 'Recepciones sin diferencias', formato: 'pct', mejor: 'más es mejor' },
  { area: 'herramientas', clave: 'pct_devueltas_a_tiempo', nombre: 'Herramientas devueltas a tiempo', formato: 'pct', mejor: 'más es mejor' },
];

function fmtValor(v: unknown, f: Formato): string {
  if (v == null) return '—';
  const n = Number(v);
  if (f === 'pct') return `${fmtNumero(n)} %`;
  return n < 48 ? `${fmtNumero(n)} h` : `${fmtNumero(Math.round(n / 2.4) / 10)} días`;
}

function IndicadoresPorObra({ obras }: { obras: { id: string; codigo: string; nombre: string }[] }) {
  const hasta = hoySV();
  const d = new Date(`${hasta}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 29);
  const desde = d.toISOString().slice(0, 10);

  const consultas = useQueries({
    queries: obras.map((o) => ({
      queryKey: ['reportes', o.id, 'indicadores', desde, hasta],
      queryFn: async () => {
        const { data, error } = await supabase.rpc('indicadores_proyecto', { p_proyecto: o.id, p_desde: desde, p_hasta: hasta });
        if (error) throw error;
        return data as Record<string, Record<string, unknown>>;
      },
      retry: false,
    })),
  });

  return (
    <section className="grid gap-2">
      <h2 className="font-semibold">Indicadores de los últimos 30 días</h2>
      <p className="text-sm text-tenue">Los mismos de Reportes → Indicadores, por obra. «—» es que no hubo casos en el periodo.</p>
      <div className="tarjeta tabla-desliza overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-tenue">
            <tr className="border-b border-linea">
              <th className="px-3 py-2 font-medium">Obra</th>
              {COMPARADOS.map((c) => (
                <th key={c.clave} className="px-3 py-2 text-right font-medium">{c.nombre}<span className="block font-normal">{c.mejor}</span></th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {obras.map((o, i) => {
              const q = consultas[i]!;
              return (
                <tr key={o.id}>
                  <td className="whitespace-nowrap px-3 py-2"><Link to={`/p/${o.id}/reportes`} className="font-mono text-xs hover:underline">{o.codigo}</Link></td>
                  {q.isPending ? <td colSpan={COMPARADOS.length} className="px-3 py-2 text-right text-xs text-tenue">Cargando…</td>
                    : q.isError ? <td colSpan={COMPARADOS.length} className="px-3 py-2 text-right text-xs text-tenue">Sin acceso a los indicadores de esta obra</td>
                    : COMPARADOS.map((c) => (
                      <td key={c.clave} className="num whitespace-nowrap px-3 py-2 text-right">{fmtValor(q.data[c.area]?.[c.clave], c.formato)}</td>
                    ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
