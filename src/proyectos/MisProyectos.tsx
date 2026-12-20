import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtUsd } from '../lib/formato';
import { useSesion } from '../auth/sesion';
import { Cargando, ErrorDeCarga, Llave, Pill, Rangos, Vacio } from '../ui/Estados';
import { BarraSuperior } from '../layout/BarraSuperior';
import { AyudaInstalar } from '../pwa/AyudaInstalar';
import { SELECT_BODEGA, encargadosBodega, encargadosObra, textoBodega, tituloBodega } from './proyecto';
import { NuevoProyecto } from './NuevoProyecto';

type Filtro = 'activo' | 'archivado';

export function MisProyectos() {
  const { perfil } = useSesion();
  const [filtro, setFiltro] = useState<Filtro>('activo');
  const [buscar, setBuscar] = useState('');
  const [creando, setCreando] = useState(false);
  const esAdmin = !!perfil?.es_admin;

  // RLS devuelve solo los proyectos donde la persona está asignada (el admin ve todos).
  const proyectos = useQuery({
    queryKey: ['mis-proyectos'],
    queryFn: async () => {
      const [lista, costos] = await Promise.all([
        supabase
          .from('proyectos')
          .select(`id, codigo, nombre, cliente, estado, archivado_en, ${SELECT_BODEGA}`)
          .order('nombre'),
        // Vacío para quien no ve costos: la base lo filtra.
        supabase.from('v_costos_proyecto').select('proyecto_id, existencia_usd, consumido_usd'),
      ]);
      if (lista.error) throw lista.error;
      if (costos.error) throw costos.error;
      const porProyecto = new Map(costos.data.map((c) => [c.proyecto_id, c]));
      return lista.data.map((p) => ({ ...p, costos: porProyecto.get(p.id) ?? null }));
    },
  });

  const visibles = useMemo(() => {
    const texto = buscar.trim().toLowerCase();
    return (proyectos.data ?? []).filter(
      (p) => p.estado === filtro && (!texto || `${p.codigo} ${p.nombre} ${p.cliente ?? ''}`.toLowerCase().includes(texto)),
    );
  }, [proyectos.data, filtro, buscar]);

  const cuenta = (e: Filtro) => (proyectos.data ?? []).filter((p) => p.estado === e).length;

  return (
    <div className="min-h-dvh">
      <BarraSuperior />
      <main className="mx-auto grid max-w-5xl gap-4 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-1">
            <h1 className="text-2xl font-bold">Mis proyectos</h1>
            <p className="text-tenue">Hola, {perfil?.nombre} <Rangos esAdmin={!!perfil?.es_admin} esCeo={!!perfil?.es_ceo} />. Elige un proyecto para ver su inventario.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {cuenta('activo') > 1 && <Link to="/obras" className="boton">Ver todas las obras</Link>}
            {esAdmin && !creando && <button type="button" className="boton-principal" onClick={() => setCreando(true)}>＋ Proyecto</button>}
          </div>
        </div>

        {esAdmin && creando && <NuevoProyecto cerrar={() => setCreando(false)} />}

        <AyudaInstalar />

        <div className="flex flex-wrap items-center gap-3">
          <input
            id="buscar-proyecto"
            className="campo max-w-xs"
            placeholder="Buscar proyecto…"
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
          />
          <div className="flex gap-2" role="group" aria-label="Filtrar por estado">
            <button className={`chip ${filtro === 'activo' ? 'chip-activo' : ''}`} onClick={() => setFiltro('activo')}>Activos ({cuenta('activo')})</button>
            <button className={`chip ${filtro === 'archivado' ? 'chip-activo' : ''}`} onClick={() => setFiltro('archivado')}>Archivados ({cuenta('archivado')})</button>
          </div>
        </div>

        {proyectos.isPending ? (
          <Cargando />
        ) : proyectos.isError ? (
          <ErrorDeCarga error={proyectos.error} reintentar={() => void proyectos.refetch()} />
        ) : visibles.length === 0 && buscar.trim() ? (
          <Vacio titulo="Ningún proyecto coincide con la búsqueda">
            <button type="button" className="font-medium underline" onClick={() => setBuscar('')}>Limpiar búsqueda</button>
          </Vacio>
        ) : visibles.length === 0 ? (
          <Vacio titulo={filtro === 'activo' ? 'No tienes proyectos activos' : 'No hay proyectos archivados'}>
            {esAdmin ? 'Crea uno con «＋ Proyecto».' : 'Si deberías ver un proyecto, pídele al administrador que te asigne.'}
          </Vacio>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {visibles.map((p) => (
              <li key={p.id} className="grid">
                {/* Todas las tarjetas de una fila miden lo mismo y el monto queda siempre abajo. */}
                <Link to={`/p/${p.id}`} className="tarjeta flex h-full flex-col gap-2 p-4 transition-colors hover:border-tinta">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-tenue">{p.codigo}</p>
                      <h2 className="font-semibold text-balance">{p.nombre}</h2>
                    </div>
                    {p.estado === 'activo' ? <Pill tipo="ok">Activo</Pill> : <Pill>Archivado</Pill>}
                  </div>
                  <p className="text-sm text-tenue">
                    Encargado de la obra: {textoBodega(encargadosObra(p.bodega))}
                    <br />{tituloBodega(encargadosBodega(p.bodega))}: {textoBodega(encargadosBodega(p.bodega))}
                  </p>
                  {p.costos && (
                    <p className="num mt-auto flex items-center gap-1 border-t border-linea pt-2 text-sm">
                      {p.estado === 'activo' ? 'En bodega' : 'Consumido'}{' '}
                      <b>{fmtUsd(p.estado === 'activo' ? p.costos.existencia_usd : p.costos.consumido_usd)}</b> <Llave />
                    </p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
