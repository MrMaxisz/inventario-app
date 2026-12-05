import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { fmtFecha } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useProyecto } from '../proyectos/proyecto';
import { Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { useSesion } from '../auth/sesion';
import { claveHerramientas, claveSolicitudes, nombreEstado, pillEstado, puedeDarDeAlta, puedeDespachar, useHerramientas, useSolicitudes, type HerramientaVista } from './api';
import { MisSolicitudes, SolicitudesPendientes } from './Solicitudes';

type Donde = 'aqui' | 'empresa';
type Filtro = 'todas' | 'disponibles' | 'prestadas' | 'vencidas' | 'fuera';

const FUERA = ['mantenimiento', 'danada', 'extraviada', 'baja'];

export function Herramientas() {
  const proyecto = useProyecto();
  const herramientas = useHerramientas(proyecto.id);
  const solicitudes = useSolicitudes(proyecto.id);
  const { perfil } = useSesion();
  useCambiosEnVivo(proyecto.id, ['herramientas', 'solicitudes_herramienta'], [claveHerramientas(proyecto.id), claveSolicitudes(proyecto.id)]);
  const [donde, setDonde] = useState<Donde>('aqui');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [buscar, setBuscar] = useState('');

  const deAqui = useMemo(() => (herramientas.data ?? []).filter((h) => h.proyecto_id === proyecto.id), [herramientas.data, proyecto.id]);
  const deEmpresa = useMemo(() => (herramientas.data ?? []).filter((h) => h.proyecto_id === null), [herramientas.data]);
  const base = donde === 'aqui' ? deAqui : deEmpresa;

  const cumple = (h: HerramientaVista, f: Filtro) =>
    f === 'todas' ? h.estado !== 'baja'
      : f === 'disponibles' ? h.estado === 'disponible'
        : f === 'prestadas' ? h.estado === 'prestada'
          : f === 'vencidas' ? !!h.vencida
            : FUERA.includes(h.estado);

  const filas = useMemo(() => {
    const texto = buscar.trim().toLowerCase();
    return base.filter(
      (h) => cumple(h, filtro) && (!texto || `${h.codigo} ${h.nombre} ${h.marca ?? ''} ${h.modelo ?? ''} ${h.serie ?? ''} ${h.responsable ?? ''}`.toLowerCase().includes(texto)),
    );
  }, [base, filtro, buscar]);

  const alta = puedeDarDeAlta(proyecto);
  const despacha = puedeDespachar(proyecto);
  const pendientes = (solicitudes.data ?? []).filter((s) => s.estado === 'pendiente');
  // Las mías: pendientes y las 5 más recientes ya atendidas.
  const mias = (solicitudes.data ?? []).filter((s) => s.solicitado_por === perfil?.id);
  const misVisibles = [...mias.filter((s) => s.estado === 'pendiente'), ...mias.filter((s) => s.estado !== 'pendiente').slice(0, 5)];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Herramientas</h1>
          <p className="text-sm text-tenue">
            {deAqui.filter((h) => h.estado !== 'baja').length} en el proyecto · {deAqui.filter((h) => h.estado === 'prestada').length} prestadas
            {deAqui.some((h) => h.vencida) && <> · <span className="text-error">{deAqui.filter((h) => h.vencida).length} vencidas</span></>}
          </p>
        </div>
        {alta && <Link to="nueva" className="boton-principal">＋ Alta de herramienta</Link>}
      </div>

      {despacha && <SolicitudesPendientes solicitudes={pendientes} proyectoId={proyecto.id} />}
      {!despacha && <MisSolicitudes solicitudes={misVisibles} proyectoId={proyecto.id} />}
      {!despacha && proyecto.estado === 'activo' && proyecto.permisos.rol && proyecto.permisos.rol !== 'lectura' && (
        <p className="text-sm text-tenue">Para pedir una herramienta, tócala en la lista (debe estar «Disponible») y elige <b>Pedir esta herramienta</b>.</p>
      )}

      {deEmpresa.length > 0 && (
        <nav className="flex gap-2" aria-label="Ubicación">
          <button type="button" aria-current={donde === 'aqui' ? 'page' : undefined} className={`chip ${donde === 'aqui' ? 'chip-activo' : ''}`} onClick={() => setDonde('aqui')}>
            En {proyecto.codigo} ({deAqui.length})
          </button>
          <button type="button" aria-current={donde === 'empresa' ? 'page' : undefined} className={`chip ${donde === 'empresa' ? 'chip-activo' : ''}`} onClick={() => setDonde('empresa')}>
            Bodega de la empresa ({deEmpresa.length})
          </button>
        </nav>
      )}

      <input id="buscar-herramienta" className="campo" placeholder="Buscar por código, nombre, marca, serie o responsable…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar por estado">
        {([
          ['todas', 'Todas'],
          ['disponibles', 'Disponibles'],
          ['prestadas', 'Prestadas'],
          ['vencidas', 'Vencidas'],
          ['fuera', 'Fuera de servicio'],
        ] as [Filtro, string][]).map(([f, nombre]) => (
          <button key={f} type="button" className={`chip shrink-0 ${filtro === f ? 'chip-activo' : ''}`} onClick={() => setFiltro(f)}>
            {nombre} ({base.filter((h) => cumple(h, f)).length})
          </button>
        ))}
      </div>

      {herramientas.isPending ? <Cargando /> : herramientas.isError ? <ErrorDeCarga error={herramientas.error} reintentar={() => void herramientas.refetch()} /> : filas.length === 0 ? (
        <Vacio titulo={base.length === 0 ? (donde === 'aqui' ? 'Todavía no hay herramientas en este proyecto' : 'No hay herramientas en la bodega de la empresa') : 'No hay herramientas que coincidan'}>
          {base.length === 0 && donde === 'aqui' && alta ? 'Da de alta la primera con «＋ Alta de herramienta» o trae una de la bodega de la empresa.' : 'Prueba con otra búsqueda o con otro filtro.'}
        </Vacio>
      ) : (
        <>
          {/* Celular: lista */}
          <ul className="tarjeta divide-y divide-linea md:hidden">
            {filas.map((h) => (
              <li key={h.id}>
                <Link to={h.id} className="grid gap-0.5 px-3 py-2.5 active:bg-suave">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-semibold">{h.nombre}</span>
                    <EstadoPill h={h} />
                  </span>
                  <span className="truncate text-sm text-tenue">
                    {h.codigo}{h.marca && ` · ${h.marca}`}
                    {h.estado === 'prestada' && ` · ${h.responsable ?? '—'}${h.devolver_antes_de ? `, hasta ${fmtFecha(h.devolver_antes_de)}` : ''}`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {/* PC: tabla */}
          <div className="tarjeta hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-tenue">
                <tr className="border-b border-linea">
                  <th className="px-3 py-2 font-medium">Código</th>
                  <th className="px-3 py-2 font-medium">Herramienta</th>
                  <th className="px-3 py-2 font-medium">Estado</th>
                  <th className="px-3 py-2 font-medium">Responsable</th>
                  <th className="px-3 py-2 font-medium">Devolver antes de</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {filas.map((h) => (
                  <tr key={h.id} className="hover:bg-suave">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-tenue">{h.codigo}</td>
                    <td className="px-3 py-2">
                      <Link to={h.id} className="font-medium hover:underline">{h.nombre}</Link>
                      {(h.marca || h.modelo || h.serie) && <span className="block text-xs text-tenue">{[h.marca, h.modelo, h.serie && `Serie ${h.serie}`].filter(Boolean).join(' · ')}</span>}
                    </td>
                    <td className="px-3 py-2"><EstadoPill h={h} /></td>
                    <td className="px-3 py-2 text-tenue">{h.estado === 'prestada' ? h.responsable ?? '—' : '—'}</td>
                    <td className={`whitespace-nowrap px-3 py-2 ${h.vencida ? 'font-semibold text-error' : 'text-tenue'}`}>{h.estado === 'prestada' ? fmtFecha(h.devolver_antes_de) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export function EstadoPill({ h }: { h: Pick<HerramientaVista, 'estado' | 'vencida'> }) {
  if (h.vencida) return <Pill tipo="error">Vencida</Pill>;
  return <Pill tipo={pillEstado(h.estado)}>{nombreEstado(h.estado)}</Pill>;
}
