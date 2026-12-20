import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtCantidad, fmtFecha, fmtFechaHora, fmtNumero, fmtUsd, hoySV, nombreTipoMovimiento } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useSesion } from '../auth/sesion';
import { textoBodega, tituloBodega, useProyecto, type ProyectoActual } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Llave, Pill } from '../ui/Estados';
import { numeroTraslado, useTrasladosEnVivo } from '../traslados/api';
import { numeroConteo } from '../conteo/api';
import { numeroMovimiento } from '../movimientos/Movimientos';
import { lineasPorValorizar, puedeValorizar } from './costos';
import { revertidos } from '../movimientos/usePorRevisar';
import { numeroCompra, puedeDecidirCompras } from '../urgentes/ComprasUrgentes';
import { LlegoMaterial } from './LlegoMaterial';
import { UltimosDocumentos } from '../expediente/UltimosDocumentos';
import { NivelesCompletos } from '../frentes/NivelesCompletos';
import { puedeVerExpediente } from '../usuarios/permisos';
import { puedeRevisarEntrada, soloTransporte, usePorRecoger } from '../recepcion/api';
import { numeroRequisicion, puedeComprarRequisicion, puedeCrearRequisicion, puedeDecidirRequisicion } from '../requisiciones/comun';

type Pendiente = { clave: string; etiqueta: string; tipo: 'alerta' | 'neutro'; texto: ReactNode; ruta: string };

/** Lo que la persona tiene que hacer en el proyecto, según su rol y permisos. */
function usePendientes(proyecto: ProyectoActual, usuarioId: string | undefined) {
  const p = proyecto.permisos;
  const esGerente = p.esAdmin || p.rol === 'gerente';
  const raiz = `/p/${proyecto.id}`;
  return useQuery({
    queryKey: ['inicio', proyecto.id, 'pendientes', usuarioId],
    enabled: !!usuarioId,
    queryFn: async (): Promise<Pendiente[]> => {
      const items: Pendiente[] = [];
      const activo = proyecto.estado === 'activo';

      // Entradas con diferencias pendientes de revisión.
      if (puedeRevisarEntrada(p)) {
        const { data, error } = await supabase
          .from('movimientos')
          .select('id, numero, fecha, proveedor:proveedores(nombre), revision:revisiones_entrada(movimiento_id)')
          .eq('proyecto_id', proyecto.id)
          .eq('requiere_revision', true)
          .is('revision', null)
          .order('fecha');
        if (error) throw error;
        const anulados = await revertidos(data.map((m) => m.id));
        for (const m of data.filter((x) => !anulados.has(x.id))) {
          items.push({ clave: `rev-${m.id}`, etiqueta: 'Revisar', tipo: 'alerta', ruta: `${raiz}/movimientos/${m.id}`,
            texto: <>Entrada {numeroMovimiento(m.numero)} con diferencias · {m.proveedor?.nombre} · {fmtFecha(m.fecha)}</> });
        }
      }

      // Compras urgentes por confirmar o aprobar (nadie decide la suya, salvo el admin).
      if (activo && puedeDecidirCompras(proyecto)) {
        let q = supabase.from('compras_urgentes')
          .select('id, numero, total_usd, proveedor_texto, proveedor:proveedores(nombre)')
          .eq('proyecto_id', proyecto.id).eq('estado', 'pendiente').order('registrado_en');
        if (!p.esAdmin) q = q.neq('comprado_por', usuarioId!);
        const { data, error } = await q;
        if (error) throw error;
        for (const c of data) {
          items.push({ clave: `cu-${c.id}`, etiqueta: esGerente ? 'Aprobar' : 'Confirmar', tipo: 'alerta', ruta: `${raiz}/compras-urgentes/${c.id}`,
            texto: <>Compra urgente {numeroCompra(c.numero)} · {c.proveedor?.nombre ?? c.proveedor_texto} · {fmtUsd(Number(c.total_usd))}</> });
        }
      }

      // Requisiciones: Compras decide y compra; bodega recibe; el residente termina sus borradores.
      const estados: string[] = [];
      if (activo && puedeDecidirRequisicion(proyecto)) estados.push('enviada');
      if (activo && puedeComprarRequisicion(proyecto)) estados.push('aprobada');
      if (activo && p.bodega) estados.push('comprada');
      if (activo && puedeCrearRequisicion(proyecto)) estados.push('borrador');
      if (estados.length > 0) {
        const { data, error } = await supabase
          .from('requisiciones')
          .select('id, numero, titulo, estado, creado_por, necesaria_para')
          .eq('proyecto_id', proyecto.id)
          .in('estado', estados as ('enviada' | 'aprobada' | 'comprada' | 'borrador')[])
          .order('numero');
        if (error) throw error;
        const hoy = hoySV();
        for (const r of data) {
          if (r.estado === 'borrador' && r.creado_por !== usuarioId) continue;
          const etiqueta = { enviada: 'Aprobar', aprobada: 'Comprar', comprada: 'Recibir', borrador: 'Borrador' }[r.estado as string]!;
          const vence = r.necesaria_para ? <> · para el <span className={r.necesaria_para < hoy ? 'font-semibold text-error' : ''}>{fmtFecha(r.necesaria_para)}</span></> : null;
          items.push({ clave: `rq-${r.id}`, etiqueta, tipo: r.estado === 'comprada' || r.estado === 'borrador' ? 'neutro' : 'alerta',
            ruta: `${raiz}/requisiciones/${r.id}`, texto: <>{numeroRequisicion(r.numero)} · {r.titulo}{vence}</> });
        }
      }

      // Traslados de otras obras en camino hacia esta: bodega confirma lo que llegó.
      if (activo && p.bodega) {
        const { data, error } = await supabase.from('traslados')
          .select('id, numero, origen_nombre, enviado_en, lineas:traslado_lineas(count)')
          .eq('proyecto_destino', proyecto.id).eq('estado', 'en_camino').order('enviado_en');
        if (error) throw error;
        for (const t of data) {
          const n = t.lineas[0]?.count ?? 0;
          items.push({ clave: `tr-${t.id}`, etiqueta: 'Recibir', tipo: 'alerta', ruta: `${raiz}/traslados/${t.id}`,
            texto: <>Traslado {numeroTraslado(t.numero)} de {t.origen_nombre} · {n} {n === 1 ? 'material' : 'materiales'} · {fmtFecha(t.enviado_en)}</> });
        }
      }

      // Conteo físico en curso: bodega sigue contando y quien hace ajustes lo aplica.
      if (activo && (p.bodega || p.esAdmin || p.ajustes)) {
        const { data, error } = await supabase.from('conteos')
          .select('id, numero, lineas:conteo_lineas(contado)')
          .eq('proyecto_id', proyecto.id).eq('estado', 'en_curso').maybeSingle();
        if (error) throw error;
        if (data) {
          const contados = data.lineas.filter((l) => l.contado != null).length;
          items.push({ clave: `cf-${data.id}`, etiqueta: p.bodega ? 'Contar' : 'Aplicar', tipo: p.bodega ? 'neutro' : 'alerta',
            ruta: `${raiz}/conteo/${data.id}`,
            texto: <>Conteo físico {numeroConteo(data.numero)} en curso · {contados} de {data.lineas.length} contados</> });
        }
      }

      // Entradas con costo estimado: Compras registra el costo real.
      if (puedeValorizar(proyecto)) {
        const lineas = await lineasPorValorizar(proyecto.id);
        for (const l of lineas) {
          items.push({ clave: `val-${l.linea_id}`, etiqueta: 'Costo real', tipo: 'alerta', ruta: `${raiz}/movimientos/${l.movimiento_id}`,
            texto: <>{nombreTipoMovimiento(l.tipo)} {numeroMovimiento(l.numero)} · {l.descripcion} ({fmtCantidad(l.cantidad, l.unidad)}) entró con costo estimado</> });
        }
      }
      return items;
    },
  });
}

function Kpi({ etiqueta, valor, detalle, ruta, llave }: { etiqueta: string; valor: ReactNode; detalle?: ReactNode; ruta?: string; llave?: boolean }) {
  const contenido = (
    <>
      <span className="text-xs text-tenue">{etiqueta} {llave && <Llave />}</span>
      <b className="num text-xl leading-tight md:text-2xl">{valor}</b>
      {detalle && <span className="text-xs text-tenue">{detalle}</span>}
    </>
  );
  return ruta
    ? <Link to={ruta} className="tarjeta grid content-start gap-0.5 p-3 hover:border-tinta md:p-4">{contenido}</Link>
    : <div className="tarjeta grid content-start gap-0.5 p-3 md:p-4">{contenido}</div>;
}

function Barra({ pct, tono = 'acento' }: { pct: number; tono?: 'acento' | 'tenue' | 'error' }) {
  const color = tono === 'error' ? 'bg-error' : tono === 'tenue' ? 'bg-tenue/40' : 'bg-acento';
  return (
    <div className="h-2 overflow-hidden rounded-full bg-suave" aria-hidden="true">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function Inicio() {
  const proyecto = useProyecto();
  return soloTransporte(proyecto.permisos) ? <InicioTransporte /> : <InicioProyecto />;
}

function InicioTransporte() {
  const proyecto = useProyecto();
  const lista = usePorRecoger(proyecto);
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">Inicio</h1>
      {lista.isPending ? <Cargando /> : lista.isError ? <ErrorDeCarga error={lista.error} reintentar={() => void lista.refetch()} /> : (
        <Link to={`/p/${proyecto.id}/recoger`} className="tarjeta block max-w-sm p-4 text-lg font-semibold hover:border-tinta">
          Por recoger: {fmtNumero(lista.data.length)} {lista.data.length === 1 ? 'requisición' : 'requisiciones'}
        </Link>
      )}
    </div>
  );
}

function InicioProyecto() {
  const proyecto = useProyecto();
  const { perfil } = useSesion();
  const raiz = `/p/${proyecto.id}`;
  const verCostos = proyecto.permisos.verCostos;
  useCambiosEnVivo(proyecto.id, ['saldos', 'movimientos', 'compras_urgentes', 'requisiciones', 'revisiones_entrada'], [['inicio', proyecto.id]]);
  useTrasladosEnVivo(proyecto.id, [['inicio', proyecto.id]]);
  useCambiosEnVivo(proyecto.id, ['conteos'], [['inicio', proyecto.id]]);

  const resumen = useQuery({
    queryKey: ['inicio', proyecto.id, 'resumen'],
    queryFn: async () => {
      const desde = new Date(Date.now() - 7 * 86_400_000).toISOString();
      const [existencias, semana, ultimos, costos] = await Promise.all([
        supabase.from('v_existencias').select('cantidad, bajo_minimo').eq('proyecto_id', proyecto.id),
        supabase.from('movimientos').select('id', { count: 'exact', head: true }).eq('proyecto_id', proyecto.id).gte('fecha', desde),
        supabase
          .from('movimientos')
          .select('id, numero, tipo, fecha, destino, requiere_revision, registrado:perfiles!movimientos_registrado_por_fkey(nombre), proveedor:proveedores(nombre), lineas:movimiento_lineas(id)')
          .eq('proyecto_id', proyecto.id)
          .order('fecha', { ascending: false })
          .limit(8),
        // Vacío para quien no ve costos: lo filtra la base.
        supabase.from('v_costos_proyecto').select('*').eq('proyecto_id', proyecto.id).maybeSingle(),
      ]);
      if (existencias.error) throw existencias.error;
      if (semana.error) throw semana.error;
      if (ultimos.error) throw ultimos.error;
      if (costos.error) throw costos.error;
      return {
        conExistencia: existencias.data.filter((e) => Number(e.cantidad) > 0).length,
        bajoMinimo: existencias.data.filter((e) => e.bajo_minimo).length,
        semana: semana.count ?? 0,
        ultimos: ultimos.data,
        costos: costos.data,
      };
    },
  });
  const pendientes = usePendientes(proyecto, perfil?.id);
  const estimadas = useQuery({
    queryKey: ['inicio', proyecto.id, 'estimadas'],
    enabled: verCostos,
    queryFn: async () => (await lineasPorValorizar(proyecto.id)).length,
  });

  if (resumen.isPending) return <Cargando />;
  if (resumen.isError) return <ErrorDeCarga error={resumen.error} reintentar={() => void resumen.refetch()} />;

  const r = resumen.data;
  const c = r.costos;
  const presupuesto = c?.presupuesto_usd != null ? Number(c.presupuesto_usd) : null;
  const consumido = Number(c?.consumido_usd ?? 0);
  const pct = presupuesto ? (consumido / presupuesto) * 100 : null;
  const recibido = Number(c?.recibido_usd ?? 0);
  const accionables = (pendientes.data ?? []).filter((x) => x.tipo === 'alerta').length;

  const filasCosto: { nombre: string; valor: number; nota?: string }[] = c ? [
    { nombre: 'Recibido', valor: recibido, nota: 'Entradas, compras urgentes y carga inicial' },
    { nombre: 'Consumido', valor: consumido, nota: 'Salidas a obra menos devoluciones' },
    { nombre: 'Trasladado', valor: Number(c.trasladado_usd ?? 0), nota: 'Enviado a otras obras o bodegas, menos lo recibido de otras obras' },
    { nombre: 'Ajustes', valor: Number(c.ajustes_usd ?? 0), nota: 'Conteos, mermas y faltantes' },
    { nombre: 'En bodega', valor: Number(c.existencia_usd ?? 0), nota: 'Valor de la existencia al costo promedio' },
  ] : [];

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Inicio</h1>
          <p className="text-sm text-tenue">{proyecto.codigo} · {proyecto.nombre}. Se actualiza en vivo.</p>
          <p className="text-sm text-tenue md:hidden">Encargado de la obra: {textoBodega(proyecto.encargados)}</p>
          <p className="text-sm text-tenue md:hidden">{tituloBodega(proyecto.bodega)}: {textoBodega(proyecto.bodega)}</p>
        </div>
      </div>

      {proyecto.permisos.rol === 'residente' && <LlegoMaterial />}
      {['residente', 'gerente', 'compras'].includes(proyecto.permisos.rol ?? '') && puedeVerExpediente(proyecto.permisos) &&
        <UltimosDocumentos proyecto={proyecto.id} />}
      {['residente', 'gerente', 'bodeguero', 'compras'].includes(proyecto.permisos.rol ?? '') &&
        <NivelesCompletos proyecto={proyecto.id} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {verCostos && c ? (
          <>
            <Kpi etiqueta="Valor en bodega" llave valor={fmtUsd(Number(c.existencia_usd))} detalle={`${fmtNumero(r.conExistencia)} materiales con existencia`} ruta={`${raiz}/inventario`} />
            <Kpi etiqueta="Consumido" llave valor={fmtUsd(consumido)}
              detalle={pct != null ? `${fmtNumero(Math.round(pct * 10) / 10)} % del presupuesto` : 'Sin presupuesto definido'} />
          </>
        ) : (
          <>
            <Kpi etiqueta="Materiales con existencia" valor={fmtNumero(r.conExistencia)} ruta={`${raiz}/inventario`} />
            <Kpi etiqueta="Movimientos en 7 días" valor={fmtNumero(r.semana)} ruta={`${raiz}/movimientos`} />
          </>
        )}
        <Kpi etiqueta="Bajo mínimo" valor={<span className={r.bajoMinimo > 0 ? 'text-alerta' : ''}>{fmtNumero(r.bajoMinimo)}</span>}
          detalle={r.bajoMinimo > 0 ? 'Ver cuáles' : 'Todo sobre el mínimo'} ruta={r.bajoMinimo > 0 ? `${raiz}/inventario?bajo=1` : undefined} />
        <Kpi etiqueta="Por atender" valor={pendientes.isPending ? '…' : <span className={accionables > 0 ? 'text-alerta' : ''}>{fmtNumero(accionables)}</span>}
          detalle={accionables > 0 ? 'Esperan tu decisión' : 'Nada urgente para ti'} />
      </div>

      <div className={`grid gap-5 ${verCostos && c ? 'lg:grid-cols-2' : ''}`}>
        {verCostos && c && (
          <section className="tarjeta grid content-start gap-3 p-4">
            <h2 className="font-semibold">Costos del proyecto <Llave /></h2>
            <div className="grid gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>Consumido contra presupuesto</span>
                <span className="num font-semibold">{pct != null ? `${fmtNumero(Math.round(pct * 10) / 10)} %` : '—'}</span>
              </div>
              {pct != null && <Barra pct={pct} tono={pct > 100 ? 'error' : 'acento'} />}
              <span className="num text-xs text-tenue">
                {presupuesto != null ? <>{fmtUsd(consumido)} de {fmtUsd(presupuesto)} de presupuesto de material</> : 'Todavía no hay presupuesto de material.'}{' '}
                <Link to="../presupuesto" relative="path" className="underline hover:text-tinta">Ver presupuesto por partidas</Link>
              </span>
            </div>
            <dl className="grid gap-2 border-t border-linea pt-3">
              {filasCosto.map((f) => (
                <div key={f.nombre} className="grid gap-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <dt>{f.nombre} <span className="text-xs text-tenue">· {f.nota}</span></dt>
                    <dd className="num shrink-0 font-medium">{fmtUsd(f.valor)}</dd>
                  </div>
                  {f.nombre !== 'Ajustes' && recibido > 0 && <Barra pct={(Math.abs(f.valor) / recibido) * 100} tono={f.nombre === 'Consumido' ? 'acento' : 'tenue'} />}
                </div>
              ))}
            </dl>
            {(estimadas.data ?? 0) > 0 && (
              <p className="rounded-md bg-alerta-fondo px-3 py-2 text-xs text-alerta">
                {estimadas.data} {estimadas.data === 1 ? 'línea de entrada usa' : 'líneas de entrada usan'} costo estimado: los montos cambiarán cuando Compras registre el costo real.
              </p>
            )}
          </section>
        )}

        <section className="grid content-start gap-2">
          <h2 className="font-semibold">Por atender</h2>
          {pendientes.isPending ? (
            <Cargando />
          ) : pendientes.isError ? (
            <ErrorDeCarga error={pendientes.error} reintentar={() => void pendientes.refetch()} />
          ) : pendientes.data.length === 0 ? (
            <p className="tarjeta px-3 py-4 text-sm text-tenue">Nada pendiente para ti en este proyecto.</p>
          ) : (
            <ul className="tarjeta divide-y divide-linea">
              {pendientes.data.map((x) => (
                <li key={x.clave}>
                  <Link to={x.ruta} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-2 px-3 py-2.5 text-sm hover:bg-suave active:bg-suave">
                    <span><Pill tipo={x.tipo}>{x.etiqueta}</Pill></span>
                    <span className="min-w-0">{x.texto}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="grid gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-semibold">Últimos movimientos</h2>
          <Link to={`${raiz}/movimientos`} className="text-sm text-tenue hover:text-tinta">Ver todos →</Link>
        </div>
        {r.ultimos.length === 0 ? (
          <p className="tarjeta px-3 py-4 text-sm text-tenue">Todavía no hay movimientos en este proyecto.</p>
        ) : (
          <ul className="tarjeta divide-y divide-linea">
            {r.ultimos.map((m) => (
              <li key={m.id}>
                <Link to={`${raiz}/movimientos/${m.id}`} className="grid gap-0.5 px-3 py-2.5 text-sm hover:bg-suave active:bg-suave md:grid-cols-[11.5rem_minmax(0,1fr)_auto] md:items-center md:gap-3">
                  <span className="text-tenue max-md:text-xs">{fmtFechaHora(m.fecha)}</span>
                  <span className="min-w-0 truncate">
                    <b>{nombreTipoMovimiento(m.tipo)} {numeroMovimiento(m.numero)}</b>
                    <span className="text-tenue"> · {m.proveedor?.nombre ?? m.destino ?? ''}{(m.proveedor?.nombre ?? m.destino) ? ' · ' : ''}{m.lineas.length} {m.lineas.length === 1 ? 'material' : 'materiales'}</span>
                  </span>
                  <span className="text-xs text-tenue">{m.registrado?.nombre}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
