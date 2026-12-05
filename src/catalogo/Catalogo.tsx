import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BarraSuperior } from '../layout/BarraSuperior';
import { fmtCantidad } from '../lib/formato';
import { Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { useMaterialesCatalogo, usePermisosCatalogo } from './api';
import { Proveedores } from './Proveedores';
import { Unidades } from './Unidades';

type Pestana = 'materiales' | 'proveedores' | 'unidades';

/** Marco de las pantallas del catálogo (fuera de un proyecto: es común a todos). */
export function PaginaCatalogo({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <BarraSuperior />
      <main className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-4 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {children}
      </main>
    </div>
  );
}

export function Catalogo() {
  const [params, setParams] = useSearchParams();
  const pedida = params.get('ver');
  const pestana: Pestana = pedida === 'proveedores' || pedida === 'unidades' ? pedida : 'materiales';
  const permisos = usePermisosCatalogo();

  const pestanas: { valor: Pestana; nombre: string }[] = [
    { valor: 'materiales', nombre: 'Materiales' },
    { valor: 'proveedores', nombre: 'Proveedores' },
    { valor: 'unidades', nombre: 'Unidades' },
  ];

  return (
    <PaginaCatalogo>
      <div className="grid gap-1">
        <Link to="/" className="text-sm text-tenue hover:text-tinta">← Mis proyectos</Link>
        <h1 className="text-2xl font-bold">Catálogo</h1>
        <p className="text-sm text-tenue">
          Materiales, proveedores y unidades que usan todos los proyectos.{' '}
          {permisos.editar ? 'Puedes crear y editar.' : permisos.crear ? 'Puedes agregar materiales y proveedores; editarlos le toca a Compras o al administrador.' : 'Solo consulta.'}
        </p>
      </div>

      <nav className="-mx-4 overflow-x-auto px-4" aria-label="Secciones del catálogo">
        <div className="flex gap-2">
          {pestanas.map((p) => (
            <button key={p.valor} type="button" aria-current={pestana === p.valor ? 'page' : undefined}
              className={`chip ${pestana === p.valor ? 'chip-activo' : ''}`}
              onClick={() => setParams(p.valor === 'materiales' ? {} : { ver: p.valor }, { replace: true })}>
              {p.nombre}
            </button>
          ))}
        </div>
      </nav>

      {pestana === 'materiales' && <Materiales puedeCrear={permisos.crear} />}
      {pestana === 'proveedores' && <Proveedores puedeCrear={permisos.crear} puedeEditar={permisos.editar} />}
      {pestana === 'unidades' && <Unidades puedeEditar={permisos.unidades} />}
    </PaginaCatalogo>
  );
}

function Materiales({ puedeCrear }: { puedeCrear: boolean }) {
  const materiales = useMaterialesCatalogo();
  const [buscar, setBuscar] = useState('');
  const [categoria, setCategoria] = useState<string | null>(null);
  const [inactivos, setInactivos] = useState(false);

  const categorias = useMemo(
    () => [...new Set((materiales.data ?? []).map((m) => m.categoria))].sort((a, b) => a.localeCompare(b, 'es')),
    [materiales.data],
  );
  const filas = useMemo(() => {
    const texto = buscar.trim().toLowerCase();
    return (materiales.data ?? []).filter(
      (m) =>
        (inactivos || m.activo) &&
        (!categoria || m.categoria === categoria) &&
        (!texto || `${m.codigo} ${m.descripcion} ${m.especificacion ?? ''}`.toLowerCase().includes(texto)),
    );
  }, [materiales.data, buscar, categoria, inactivos]);
  const totalInactivos = (materiales.data ?? []).filter((m) => !m.activo).length;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <input id="buscar-catalogo" className="campo min-w-0 flex-1" placeholder="Buscar por nombre, código o especificación…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        {puedeCrear && <Link to="/catalogo/materiales/nuevo" className="boton-principal">＋ Nuevo material</Link>}
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar materiales">
        <button className={`chip shrink-0 ${!categoria ? 'chip-activo' : ''}`} onClick={() => setCategoria(null)}>Todas</button>
        {categorias.map((c) => (
          <button key={c} className={`chip shrink-0 ${categoria === c ? 'chip-activo' : ''}`} onClick={() => setCategoria(categoria === c ? null : c)}>{c}</button>
        ))}
        {totalInactivos > 0 && (
          <button className={`chip shrink-0 ${inactivos ? 'chip-activo' : ''}`} onClick={() => setInactivos((v) => !v)}>Incluir desactivados ({totalInactivos})</button>
        )}
      </div>

      {materiales.isPending ? <Cargando /> : materiales.isError ? <ErrorDeCarga error={materiales.error} reintentar={() => void materiales.refetch()} /> : filas.length === 0 ? (
        <Vacio titulo="No hay materiales que coincidan">{puedeCrear ? 'Prueba con otra búsqueda o agrega el material nuevo.' : 'Prueba con otra búsqueda o quita los filtros.'}</Vacio>
      ) : (
        <>
          <p className="text-sm text-tenue">{filas.length} {filas.length === 1 ? 'material' : 'materiales'}</p>
          {/* Celular: lista */}
          <ul className="tarjeta divide-y divide-linea md:hidden">
            {filas.map((m) => (
              <li key={m.id}>
                <Link to={`/catalogo/materiales/${m.id}`} className="grid gap-0.5 px-3 py-2.5 active:bg-suave">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-semibold">{m.descripcion}</span>
                    {!m.activo && <Pill tipo="error">Desactivado</Pill>}
                  </span>
                  <span className="truncate text-sm text-tenue">
                    {m.codigo} · {m.categoria} · en {m.unidad_base}{m.alternas.length > 0 && ` · ${m.alternas.map((a) => `${a.unidad} = ${fmtCantidad(a.factor, m.unidad_base)}`).join(', ')}`}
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
                  <th className="px-3 py-2 font-medium">Material</th>
                  <th className="px-3 py-2 font-medium">Categoría</th>
                  <th className="px-3 py-2 font-medium">Unidad base</th>
                  <th className="px-3 py-2 font-medium">Presentaciones de compra</th>
                  <th className="px-3 py-2 text-right font-medium">Mínimo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {filas.map((m) => (
                  <tr key={m.id} className="hover:bg-suave">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-tenue">{m.codigo}</td>
                    <td className="px-3 py-2">
                      <Link to={`/catalogo/materiales/${m.id}`} className="font-medium hover:underline">{m.descripcion}</Link>
                      {!m.activo && <span className="ml-2"><Pill tipo="error">Desactivado</Pill></span>}
                      {m.especificacion && <span className="block text-xs text-tenue">{m.especificacion}</span>}
                    </td>
                    <td className="px-3 py-2 text-tenue">{m.categoria}</td>
                    <td className="px-3 py-2">{m.unidad_base}</td>
                    <td className="px-3 py-2 text-tenue">{m.alternas.length ? m.alternas.map((a) => `1 ${a.unidad} = ${fmtCantidad(a.factor, m.unidad_base)}`).join(' · ') : '—'}</td>
                    <td className="num whitespace-nowrap px-3 py-2 text-right text-tenue">{fmtCantidad(Number(m.stock_minimo), m.unidad_base)}</td>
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
