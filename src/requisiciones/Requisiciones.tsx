import { useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtFecha, hoySV } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useSesion } from '../auth/sesion';
import { useProyecto } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import {
  PillEstadoRequisicion, estadosPorAtender, numeroRequisicion, puedeCrearRequisicion, type EstadoRequisicion,
} from './comun';

type Filtro = 'abiertas' | 'por-atender' | 'borradores' | 'enviadas' | 'aprobadas' | 'compradas' | 'cerradas' | 'todas';

const ABIERTAS: EstadoRequisicion[] = ['borrador', 'enviada', 'aprobada', 'comprada'];

export function Requisiciones() {
  const proyecto = useProyecto();
  const { perfil } = useSesion();
  const porAtender = estadosPorAtender(proyecto);
  const [filtro, setFiltro] = useState<Filtro>(porAtender.length > 0 ? 'por-atender' : 'abiertas');
  const base = ['requisiciones', proyecto.id];
  useCambiosEnVivo(proyecto.id, ['requisiciones'], [base]);

  const consulta = useQuery({
    queryKey: [...base, 'lista'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('requisiciones')
        .select(`id, numero, estado, titulo, necesaria_para, creado_por, creado_en, enviada_en, numero_oc,
          autor:perfiles!requisiciones_creado_por_fkey(nombre),
          proveedor:proveedores(nombre),
          lineas:requisicion_lineas(id)`)
        .eq('proyecto_id', proyecto.id)
        .order('numero', { ascending: false })
        .limit(300);
      if (error) throw error;
      // Los borradores son de su autor: a los demás no les sirven en la lista.
      return data.filter((r) => r.estado !== 'borrador' || r.creado_por === perfil?.id);
    },
  });

  const todas = consulta.data ?? [];
  const cuenta = (estados: EstadoRequisicion[]) => todas.filter((r) => estados.includes(r.estado)).length;
  const FILTROS: { valor: Filtro; nombre: string; estados?: EstadoRequisicion[]; ver?: boolean }[] = [
    { valor: 'por-atender', nombre: porAtender.includes('enviada') && porAtender.includes('aprobada') ? 'Por aprobar o comprar' : porAtender.includes('enviada') ? 'Por aprobar' : 'Por comprar', estados: porAtender, ver: porAtender.length > 0 },
    { valor: 'abiertas', nombre: 'Abiertas', estados: ABIERTAS },
    { valor: 'borradores', nombre: 'Mis borradores', estados: ['borrador'], ver: puedeCrearRequisicion(proyecto) || cuenta(['borrador']) > 0 },
    { valor: 'enviadas', nombre: 'Enviadas', estados: ['enviada'] },
    { valor: 'aprobadas', nombre: 'Aprobadas', estados: ['aprobada'] },
    { valor: 'compradas', nombre: 'Compradas', estados: ['comprada'] },
    { valor: 'cerradas', nombre: 'Recibidas y rechazadas', estados: ['recibida', 'rechazada'] },
    { valor: 'todas', nombre: 'Todas' },
  ];
  const visibles = FILTROS.filter((f) => f.ver !== false);
  const actual = visibles.find((f) => f.valor === filtro) ?? visibles[0]!;
  const filas = actual.estados ? todas.filter((r) => actual.estados!.includes(r.estado)) : todas;
  const hoy = hoySV();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Requisiciones</h1>
          <p className="text-sm text-tenue">Pedidos de material a Compras: el residente la envía, Compras la aprueba y registra la orden de compra, y bodega la recibe con una entrada.</p>
        </div>
        {puedeCrearRequisicion(proyecto) && <Link to={`/p/${proyecto.id}/requisiciones/nueva`} className="boton-principal">＋ Nueva requisición</Link>}
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Estado">
        {visibles.map((f) => (
          <button key={f.valor} className={`chip shrink-0 ${actual.valor === f.valor ? 'chip-activo' : ''}`} onClick={() => setFiltro(f.valor)}>
            {f.nombre}{f.estados && f.valor !== 'cerradas' && consulta.data ? ` (${cuenta(f.estados)})` : ''}
          </button>
        ))}
      </div>

      {consulta.isPending ? (
        <Cargando />
      ) : consulta.isError ? (
        <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />
      ) : filas.length === 0 ? (
        <Vacio titulo={actual.valor === 'por-atender' ? 'Nada pendiente' : 'No hay requisiciones con este filtro'}>
          {actual.valor === 'por-atender' ? 'No hay requisiciones esperando tu decisión o tu compra.' : 'Prueba con otro estado.'}
        </Vacio>
      ) : (
        <ul className="tarjeta divide-y divide-linea">
          {filas.map((r) => {
            const atrasada = !!r.necesaria_para && r.necesaria_para < hoy && ABIERTAS.includes(r.estado);
            return (
              <li key={r.id}>
                <Link to={r.id} className="grid gap-0.5 px-3 py-2.5 hover:bg-suave active:bg-suave md:grid-cols-[6.5rem_minmax(0,1fr)_9rem_7rem] md:items-center md:gap-3">
                  <span className="hidden font-mono text-sm text-tenue md:block">{numeroRequisicion(r.numero)}</span>
                  <span className="min-w-0">
                    <span className="flex items-center justify-between gap-2">
                      <b className="truncate">{r.titulo}</b>
                      <span className="md:hidden"><PillEstadoRequisicion estado={r.estado} /></span>
                    </span>
                    <span className="block truncate text-sm text-tenue">
                      <span className="font-mono md:hidden">{numeroRequisicion(r.numero)} · </span>
                      {r.autor?.nombre} · {r.lineas.length} {r.lineas.length === 1 ? 'material' : 'materiales'}
                      {r.numero_oc && <> · {r.numero_oc}{r.proveedor ? ` (${r.proveedor.nombre})` : ''}</>}
                    </span>
                  </span>
                  <span className={`text-sm ${atrasada ? 'font-semibold text-error' : 'text-tenue'}`}>
                    {r.necesaria_para ? <>Para el {fmtFecha(r.necesaria_para)}{atrasada && ' · vencida'}</> : <span className="max-md:hidden">Sin fecha</span>}
                  </span>
                  <span className="hidden md:block md:text-right"><PillEstadoRequisicion estado={r.estado} /></span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
