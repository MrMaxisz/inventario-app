import { useCallback } from 'react';
import { Link, NavLink, Outlet, useLocation, useParams } from 'react-router';
import { useMenu } from './useMenu';
import { useCargarProyecto, ProyectoProvider, textoBodega } from '../proyectos/proyecto';
import { useSesion } from '../auth/sesion';
import { nombreRol } from '../lib/formato';
import { Cargando, ErrorDeCarga, Pill, Rangos, Vacio } from '../ui/Estados';
import { Logo } from '../ui/Logo';
import { EnlaceAyuda, EstadoConexion, FranjaSinConexion } from './BarraSuperior';
import { MenuRegistrar, accionesRegistro } from './MenuRegistrar';
import { usePorRevisar } from '../movimientos/usePorRevisar';
import { useComprasPorDecidir } from '../urgentes/ComprasUrgentes';
import { useRequisicionesPorAtender } from '../requisiciones/comun';
import { usePorRecibir } from '../traslados/api';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { usePendientes, useVencidas } from '../herramientas/api';
import { veCierre } from '../proyectos/cierre';
import { puedeVerExpediente } from '../usuarios/permisos';
import { puedeRevisarEntrada, puedeVerPorRecoger, soloTransporte } from '../recepcion/api';

// Solo se muestran las secciones ya construidas: nada de enlaces a pantallas vacías.
const SECCIONES = [
  { ruta: 'inicio', nombre: 'Inicio', icono: 'M3 10l9-6 9 6v10H3zM9 20v-6h6v6' },
  { ruta: 'recoger', nombre: 'Por recoger', icono: 'M3 7h12v10H3zM15 10h3l3 3v4h-6M6 17v2m12-2v2' },
  { ruta: 'inventario', nombre: 'Inventario', icono: 'M4 7h16M4 7v12h16V7M4 7l2-3h12l2 3M9 11h6' },
  { ruta: 'movimientos', nombre: 'Movimientos', icono: 'M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3' },
  { ruta: 'requisiciones', nombre: 'Requisiciones', icono: 'M9 4h6l1 2h3v15H5V6h3zM9 4v3h6V4M8 11h8M8 15h5' },
  { ruta: 'compras-urgentes', nombre: 'Compras urgentes', icono: 'M5 6h15l-2 8H7L5 3H2M9 20a1 1 0 100-2 1 1 0 000 2zM17 20a1 1 0 100-2 1 1 0 000 2z' },
  { ruta: 'traslados', nombre: 'Traslados', icono: 'M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4' },
  { ruta: 'conteo', nombre: 'Conteo físico', icono: 'M9 4h6l1 2h3v15H5V6h3zM9 4v3h6V4M8 12l2 2 4-4M8 17h8' },
  { ruta: 'herramientas', nombre: 'Herramientas', icono: 'M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z' },
  { ruta: 'frentes', nombre: 'Niveles y frentes', icono: 'M4 7l8-4 8 4-8 4zM4 12l8 4 8-4M4 17l8 4 8-4' },
  { ruta: 'presupuesto', nombre: 'Presupuesto', icono: 'M4 5h16v14H4zM4 10h16M9 10v9M15 10v9', soloCostos: true },
  { ruta: 'expediente', nombre: 'Expediente', icono: 'M3 7h7l2 2h9v11H3zM3 9V5h7l2 2h7v2' },
  { ruta: 'reportes', nombre: 'Reportes', icono: 'M4 20h16M7 16v-5M12 16V6M17 16v-8' },
  { ruta: 'equipo', nombre: 'Equipo', icono: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20a6 6 0 0112 0M16 11a3 3 0 100-6M21 20a6 6 0 00-4-5.6' },
  { ruta: 'datos', nombre: 'Datos y ubicación', icono: 'M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11zM12 12a2 2 0 100-4 2 2 0 000 4z' },
] as { ruta: string; nombre: string; icono: string; soloCostos?: boolean }[];

const ICONO_USUARIOS = 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0';
const ICONO_CATALOGO = 'M4 5h7v14H4zM13 5h7v14h-7M7 9h1M7 13h1M16 9h1M16 13h1';
const ICONO_CIERRE = 'M5 4h14v5H5zM6 9v11h12V9M10 13h4';
const ICONO_AYUDA = 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17h.01';

// En celular caben cuatro secciones y «＋ Registrar»; el resto va en «Más».
const EN_BARRA = ['inicio', 'inventario', 'movimientos'];

/** Menú «Más» de la barra inferior (celular): secciones restantes, cambiar de proyecto y salir. */
function MenuMas({ contadores, salir, esAdmin, rol, cierre, verCostos, veRecoleccion, veExpediente }: { contadores: Record<string, number | undefined>; salir: () => void; esAdmin: boolean; rol: string | null; cierre: string | null; verCostos: boolean; veRecoleccion: boolean; veExpediente: boolean }) {
  const { perfil } = useSesion();
  const { abierto, setAbierto, caja } = useMenu<HTMLDivElement>();
  const resto = SECCIONES.filter((s) => !EN_BARRA.includes(s.ruta) && (!s.soloCostos || verCostos) && (s.ruta !== 'recoger' || veRecoleccion) && (s.ruta !== 'expediente' || veExpediente));
  const total = resto.reduce((n, s) => n + (contadores[s.ruta] ?? 0), 0);
  // «Más» se resalta si estás en una de sus secciones.
  const { pathname } = useLocation();
  const activo = resto.some((s) => pathname.includes(`/${s.ruta}`));
  return (
    <div ref={caja} className="relative">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}
        className={`relative grid w-full justify-items-center gap-0.5 py-2 text-xs ${activo || abierto ? 'font-semibold text-tinta' : 'text-tenue'}`}>
        <Icono d="M5 13a1 1 0 100-2 1 1 0 000 2zM12 13a1 1 0 100-2 1 1 0 000 2zM19 13a1 1 0 100-2 1 1 0 000 2z" />Más
        <span className="absolute right-[calc(50%-1.6rem)] top-1"><Contador n={total} /></span>
      </button>
      {abierto && (
        <ul className="tarjeta absolute bottom-full right-2 z-40 mb-2 grid w-60 gap-0.5 p-1 shadow-lg">
          <li className="grid gap-1 border-b border-linea px-3 pb-2 pt-1.5">
            <span className="truncate text-sm font-semibold">{perfil?.nombre}</span>
            <Rangos esAdmin={!!perfil?.es_admin} esCeo={!!perfil?.es_ceo} rol={rol} />
          </li>
          {resto.map((s) => (
            <li key={s.ruta}>
              <NavLink to={s.ruta} className={({ isActive }) => `flex items-center gap-2 rounded-md px-3 py-2.5 hover:bg-suave ${isActive ? 'font-semibold' : ''}`}>
                <Icono d={s.icono} /><span className="flex-1">{s.nombre}</span><Contador n={contadores[s.ruta]} />
              </NavLink>
            </li>
          ))}
          {cierre && (
            <li>
              <NavLink to="cerrar" className={({ isActive }) => `flex items-center gap-2 rounded-md px-3 py-2.5 hover:bg-suave ${isActive ? 'font-semibold' : ''}`}>
                <Icono d={ICONO_CIERRE} />{cierre}
              </NavLink>
            </li>
          )}
          <li className="my-1 border-t border-linea" aria-hidden="true" />
          {esAdmin && <li><Link to="/admin/usuarios" className="flex items-center gap-2 rounded-md px-3 py-2.5 hover:bg-suave"><Icono d={ICONO_USUARIOS} />Usuarios</Link></li>}
          <li><Link to="/cuenta" className="flex items-center gap-2 rounded-md px-3 py-2.5 hover:bg-suave"><Icono d={ICONO_USUARIOS} />Mi cuenta</Link></li>
          <li><Link to="/catalogo" className="flex items-center gap-2 rounded-md px-3 py-2.5 hover:bg-suave"><Icono d={ICONO_CATALOGO} />Catálogo</Link></li>
          <li><EnlaceAyuda className="flex w-full gap-2 rounded-md px-3 py-2.5 hover:bg-suave"><Icono d={ICONO_AYUDA} /><span className="flex-1">Ayuda y sugerencias</span></EnlaceAyuda></li>
          <li><Link to="/" className="flex items-center gap-2 rounded-md px-3 py-2.5 hover:bg-suave"><Icono d="M4 7h16M4 12h16M4 17h10" />Cambiar de proyecto</Link></li>
          <li><button type="button" className="flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-left text-tenue hover:bg-suave" onClick={salir}><Icono d="M15 12H4M8 8l-4 4 4 4M13 4h6v16h-6" />Salir</button></li>
        </ul>
      )}
    </div>
  );
}

/** Número pequeño junto a una sección (p. ej. entradas por revisar). */
function Contador({ n }: { n: number | undefined }) {
  if (!n) return null;
  return (
    <span className="min-w-5 rounded-full bg-alerta px-1.5 text-center text-xs font-bold leading-5 text-white" aria-label={`${n} por revisar`}>
      {n}
    </span>
  );
}

function Icono({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function ProyectoLayout() {
  const { proyectoId } = useParams();
  const { perfil, salir } = useSesion();
  const consulta = useCargarProyecto(proyectoId);
  const p0 = consulta.data;
  const transporte = !!p0 && soloTransporte(p0.permisos);
  const veRecoleccion = !!p0 && puedeVerPorRecoger(p0.permisos);
  const veRevisiones = !!p0 && puedeRevisarEntrada(p0.permisos);
  const porRevisar = usePorRevisar(p0?.id ?? '', veRevisiones);
  const porDecidir = useComprasPorDecidir(p0 ?? undefined, perfil?.id);
  const porAtender = useRequisicionesPorAtender(p0 ?? undefined);
  const porRecibir = usePorRecibir(transporte ? undefined : p0 ?? undefined);
  // Préstamos de herramientas vencidos: los atiende bodega.
  const vencidas = useVencidas(p0 && p0.permisos.bodega ? p0.id : undefined);
  // Solicitudes de herramientas por despachar (bodega), al instante.
  const pendientes = usePendientes(p0 && p0.permisos.bodega && p0.estado === 'activo' ? p0.id : undefined);
  useCambiosEnVivo(p0 && p0.permisos.bodega ? p0.id : undefined, ['solicitudes_herramienta', 'herramientas'], [['herramientas', p0?.id ?? '', 'pendientes'], ['herramientas', p0?.id ?? '', 'vencidas']]);
  // Si el admin cambia el equipo (roles o permisos), se vuelve a leer todo lo que está en pantalla:
  // p. ej. al quitar «ver costos», los montos desaparecen sin recargar.
  useCambiosEnVivo(p0?.id, ['proyecto_miembros'], [[]]);
  const idProyecto = p0?.id ?? '';
  useCambiosEnVivo(transporte ? undefined : p0?.id, ['frentes'], [
    ['frentes', idProyecto], ['movimientos', idProyecto], ['requisiciones', idProyecto],
    ['inventario', idProyecto], ['reportes', idProyecto],
  ]);
  const contadores: Record<string, number | undefined> = {
    movimientos: veRevisiones ? porRevisar.data : undefined,
    requisiciones: porAtender.data,
    'compras-urgentes': porDecidir.data,
    traslados: porRecibir.data,
    herramientas: (vencidas.data ?? 0) + (pendientes.data ?? 0) || undefined,
  };

  // Alto del encabezado del celular: lo usan las barras que quedan fijas debajo (p. ej. el buscador).
  const encabezado = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const raiz = document.documentElement;
    const medir = () => raiz.style.setProperty('--alto-encabezado', `${el.offsetHeight}px`);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => { obs.disconnect(); raiz.style.removeProperty('--alto-encabezado'); };
  }, []);

  if (consulta.isPending) return <Cargando pantallaCompleta />;
  if (consulta.isError) return <div className="p-6"><ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} /></div>;
  if (!consulta.data) {
    return (
      <main className="mx-auto grid max-w-md gap-4 p-6">
        <Vacio titulo="Proyecto no disponible">No existe o no tienes acceso a él.</Vacio>
        <Link to="/" className="boton">Ver mis proyectos</Link>
      </main>
    );
  }
  const p = consulta.data;
  const rol = p.permisos.rolAsignado ? nombreRol(p.permisos.rolAsignado) : null;
  const etiquetaCierre = p.estado === 'archivado' ? 'Ver cierre del proyecto' : veCierre(p) ? 'Cerrar proyecto' : null;
  const veExpediente = puedeVerExpediente(p.permisos);
  const secciones = SECCIONES.filter((s) => transporte ? s.ruta === 'inicio' || s.ruta === 'recoger' :
    (!s.soloCostos || p.permisos.verCostos) && (s.ruta !== 'recoger' || veRecoleccion) && (s.ruta !== 'expediente' || veExpediente));

  return (
    <ProyectoProvider proyecto={p}>
      <FranjaSinConexion />
      <div className="fondo-lateral md:grid md:min-h-dvh md:grid-cols-[15rem_minmax(0,1fr)]">
        {/* Menú lateral (PC) */}
        {/* Fijo al bajar la página: el logo y el proyecto siempre a la vista. */}
        <aside className="hidden md:sticky md:top-(--alto-franjas,0px) md:flex md:max-h-[calc(100dvh-var(--alto-franjas,0px))] md:flex-col md:gap-0.5 md:self-start md:overflow-y-auto md:p-3">
          <Link to="/" className="mb-2 flex items-center gap-2 px-2 py-1 font-bold"><Logo className="h-7 w-7" />Inventario</Link>
          <Link to="/" className="tarjeta mb-2 grid gap-0.5 px-3 py-2 hover:border-tinta" title="Cambiar de proyecto">
            <span className="text-sm font-semibold leading-tight">{p.nombre}</span>
            <span className="text-xs text-tenue">Encargado: {textoBodega(p.encargados)}</span>
            <span className="text-xs text-tenue">Bodega: {textoBodega(p.bodega)}</span>
            <span className="text-xs text-tenue">Cambiar de proyecto ▾</span>
          </Link>
          <MenuRegistrar proyecto={p} variante="lateral" />
          {secciones.map((s) => (
            <NavLink
              key={s.ruta}
              to={s.ruta}
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-superficie font-semibold text-tinta shadow-[inset_3px_0_0_var(--color-acento)]' : 'text-tenue hover:text-tinta'}`
              }
            >
              <Icono d={s.icono} /><span className="flex-1">{s.nombre}</span><Contador n={contadores[s.ruta]} />
            </NavLink>
          ))}
          <div className="mt-3 grid gap-1.5 border-t border-linea px-2 pt-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              {transporte ? <span className="font-medium">{perfil?.nombre}</span> : <Link to="/cuenta" className="font-medium hover:underline" title="Mi cuenta">{perfil?.nombre}</Link>}
              <Rangos esAdmin={!!perfil?.es_admin} esCeo={!!perfil?.es_ceo} rol={rol} />
            </div>
            <EstadoConexion />
            {!transporte && etiquetaCierre && <Link to="cerrar" className="justify-self-start text-tenue hover:text-tinta">{etiquetaCierre}</Link>}
            {!transporte && <Link to="/catalogo" className="justify-self-start text-tenue hover:text-tinta">Catálogo</Link>}
            <EnlaceAyuda className="justify-self-start text-tenue hover:text-tinta">{transporte ? 'Ayuda' : 'Ayuda y sugerencias'}</EnlaceAyuda>
            {p.permisos.esAdmin && <Link to="/admin/usuarios" className="justify-self-start text-tenue hover:text-tinta">Administrar usuarios</Link>}
            <button className="justify-self-start text-tenue hover:text-tinta" onClick={() => void salir()}>Salir</button>
          </div>
        </aside>

        <div className="flex min-h-dvh min-w-0 flex-col">
          {/* Encabezado (celular) */}
          {/* Una sola línea para dejar más alto a la pantalla. Los encargados de bodega se ven en Inicio. */}
          <header ref={encabezado} className="sticky top-0 z-20 border-b border-linea bg-superficie/95 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
            <div className="flex min-h-11 items-center justify-between gap-3 px-4 py-1">
              <Link to="/" className="min-w-0 truncate text-sm font-semibold" title="Cambiar de proyecto">
                <span className="font-mono text-xs font-normal text-tenue">{p.codigo}</span> {p.nombre} <span className="text-tenue" aria-hidden="true">▾</span>
              </Link>
              <EstadoConexion />
            </div>
          </header>

          {p.estado === 'archivado' && (
            <div className="border-b border-linea bg-suave px-4 py-2 text-sm text-tenue">
              <Pill>Archivado</Pill> Este proyecto solo se puede consultar.{' '}
              {!transporte && <Link to="cerrar" className="underline hover:text-tinta">{p.permisos.esAdmin ? 'Ver cierre o reabrir' : 'Ver cierre'}</Link>}
            </div>
          )}

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 md:pb-8">
            <Outlet />
          </main>

          {/* Barra inferior (celular) */}
          <nav className={`sticky bottom-0 z-20 grid ${transporte ? 'grid-cols-3' : accionesRegistro(p).length > 0 ? 'grid-cols-5' : 'grid-cols-4'} border-t border-linea bg-superficie pb-[env(safe-area-inset-bottom)] md:hidden`} aria-label="Secciones">
            {(transporte ? secciones : secciones.filter((s) => EN_BARRA.includes(s.ruta))).map((s, i) => (
              <div key={s.ruta} className="contents">
                {i === 2 && <MenuRegistrar proyecto={p} variante="barra" />}
                <NavLink to={s.ruta} className={({ isActive }) => `relative grid justify-items-center gap-0.5 py-2 text-xs ${isActive ? 'font-semibold text-tinta' : 'text-tenue'}`}>
                  <Icono d={s.icono} />{s.nombre}
                  <span className="absolute right-[calc(50%-1.6rem)] top-1"><Contador n={contadores[s.ruta]} /></span>
                </NavLink>
              </div>
            ))}
            {transporte ? (
              <EnlaceAyuda className="!grid justify-items-center gap-0.5 py-2 text-xs text-tenue"><Icono d={ICONO_AYUDA} />Ayuda</EnlaceAyuda>
            ) : <MenuMas contadores={contadores} salir={() => void salir()} esAdmin={p.permisos.esAdmin} rol={rol} cierre={etiquetaCierre} verCostos={p.permisos.verCostos} veRecoleccion={veRecoleccion} veExpediente={veExpediente} />}
          </nav>
        </div>
      </div>
    </ProyectoProvider>
  );
}
