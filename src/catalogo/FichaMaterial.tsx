import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useProveedores } from '../lib/catalogo';
import { mensajeDeError } from '../lib/errores';
import { fmtCantidad, fmtCostoUnitario, fmtFecha, hoySV } from '../lib/formato';
import { Aviso, Cargando, ErrorDeCarga, Llave, Pill, Vacio } from '../ui/Estados';
import { PaginaCatalogo } from './Catalogo';
import { PreciosPagados } from './PreciosPagados';
import { leerNumero, refrescarCatalogo, useMaterialesCatalogo, usePermisosCatalogo, usePreciosMaterial, useUnidades, type Material } from './api';
import { useCodigosProveedor } from '../lib/catalogo';
import { FotoMaterial, fotoVisible, quitarFotoPropia, subirFotoPropia } from './FotoMaterial';

type FilaAlterna = { clave: string; unidad: string; factor: string };
let contador = 0;
const nuevaClave = () => `a${++contador}`;
/** Valor del selector de categoría para escribir una nueva. */
const OTRA = '__otra__';

/** Ficha de un material: ver, crear o editar (según el permiso), con sus presentaciones y precios de lista. */
export function FichaMaterial() {
  const { materialId } = useParams();
  const nuevo = !materialId;
  const materiales = useMaterialesCatalogo();
  const permisos = usePermisosCatalogo();
  const material = materiales.data?.find((m) => m.id === materialId);
  const codigos = useCodigosProveedor();
  const deEste = material ? codigos.data?.get(material.id) : undefined;

  if (materiales.isPending || permisos.cargando) return <PaginaCatalogo><Cargando /></PaginaCatalogo>;
  if (materiales.isError) return <PaginaCatalogo><ErrorDeCarga error={materiales.error} reintentar={() => void materiales.refetch()} /></PaginaCatalogo>;

  return (
    <PaginaCatalogo>
      <div className="grid gap-1">
        <Link to="/catalogo" className="text-sm text-tenue hover:text-tinta">← Catálogo</Link>
        <h1 className="text-2xl font-bold">{nuevo ? 'Nuevo material' : material?.descripcion ?? 'Material'}</h1>
        {material && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-tenue">
            <span>Código interno <span className="font-mono font-semibold text-tinta">{material.codigo}</span></span>
            {!material.activo && <Pill tipo="error">Desactivado</Pill>}
          </p>
        )}
      </div>
      {material && <SeccionFoto material={material} puedeCambiar={permisos.editar} />}
      {deEste && deEste.length > 0 && (
        <section className="tarjeta" aria-labelledby="titulo-proveedores">
          <h2 id="titulo-proveedores" className="border-b border-linea px-4 py-2.5 text-sm font-semibold">
            {deEste.length === 1 ? 'Proveedor que lo vende' : `Proveedores que lo venden (${deEste.length})`}
          </h2>
          <ul className="divide-y divide-linea">
            {deEste.map((c) => (
              <li key={`${c.proveedor}-${c.sku}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 px-4 py-2.5">
                <span className="font-medium">{c.proveedor}</span>
                <span className="text-sm text-tenue">Código del proveedor: <span className="font-mono text-base font-semibold text-tinta">{c.sku}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!nuevo && !material ? (
        <Vacio titulo="No encontramos este material">Puede que el enlace esté incompleto.</Vacio>
      ) : nuevo && !permisos.crear ? (
        <Vacio titulo="No puedes agregar materiales">Los agregan el administrador, Compras, el supervisor general, el bodeguero y el residente.</Vacio>
      ) : (nuevo ? permisos.crear : permisos.editar) ? (
        <FormMaterial key={materialId ?? 'nuevo'} material={material} existentes={materiales.data} />
      ) : (
        <VistaMaterial material={material!} />
      )}
      {material && permisos.verPrecios && <PreciosMaterial material={material} puedeEditar={permisos.editar} />}
      {material && permisos.verPreciosPagados && <PreciosPagados key={material.id} material={material} />}
    </PaginaCatalogo>
  );
}

function SeccionFoto({ material, puedeCambiar }: { material: Material; puedeCambiar: boolean }) {
  const qc = useQueryClient();
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const propia = material.foto_propia;
  const visible = fotoVisible(material);

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setError(null);
    setTrabajando(true);
    try {
      await subirFotoPropia(material.id, archivo, material.foto_propia);
      await refrescarCatalogo(qc);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setTrabajando(false);
    }
  }

  async function quitar() {
    if (!propia || !window.confirm(material.foto ? '¿Quitar tu foto? Volverá a verse la del proveedor.' : '¿Quitar la foto de este material?')) return;
    setError(null);
    setTrabajando(true);
    try {
      await quitarFotoPropia(material.id, propia);
      await refrescarCatalogo(qc);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setTrabajando(false);
    }
  }

  if (!visible && !puedeCambiar) return null;
  return (
    <section className="tarjeta flex flex-col gap-3 p-4 sm:flex-row sm:items-end" aria-label="Foto del material">
      <FotoMaterial key={visible ?? 'sin'} foto={visible} alt={`Foto de ${material.descripcion}`} tamano="ficha" />
      <div className="grid gap-2 text-sm">
        {visible ? (
          <p className="text-tenue">{propia ? 'Foto tomada por el equipo.' : <>Foto de referencia de <span className="font-medium text-tinta">{material.foto_fuente}</span>. Puede no coincidir en modelo, color o tamaño con lo que llega.</>}</p>
        ) : (
          <p className="text-tenue">Este material todavía no tiene foto.</p>
        )}
        {puedeCambiar && (
          <div className="flex flex-wrap gap-2">
            <label className={`boton ${trabajando ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}>
              {trabajando ? 'Guardando…' : propia ? 'Cambiar foto' : visible ? 'Cambiar por una foto propia' : 'Subir una foto'}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void elegir(e)} disabled={trabajando} />
            </label>
            {propia && <button type="button" className="boton" onClick={() => void quitar()} disabled={trabajando}>{material.foto ? 'Quitar mi foto' : 'Quitar foto'}</button>}
          </div>
        )}
        {error && <Aviso tipo="error">{error}</Aviso>}
      </div>
    </section>
  );
}

function VistaMaterial({ material }: { material: Material }) {
  return (
    <section className="tarjeta grid gap-3 p-4">
      <dl className="grid gap-3 sm:grid-cols-2">
        <Dato etiqueta="Categoría">{material.categoria}</Dato>
        <Dato etiqueta="Unidad base">{material.unidad_base}</Dato>
        <Dato etiqueta="Especificación">{material.especificacion ?? '—'}</Dato>
        <Dato etiqueta="Existencia mínima por defecto">{fmtCantidad(Number(material.stock_minimo), material.unidad_base)}</Dato>
        <Dato etiqueta="Presentaciones de compra">
          {material.alternas.length ? material.alternas.map((a) => `1 ${a.unidad} = ${fmtCantidad(a.factor, material.unidad_base)}`).join(' · ') : '—'}
        </Dato>
      </dl>
      <p className="text-xs text-tenue">Para corregir un dato, pídeselo a Compras o al administrador.</p>
    </section>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs font-semibold text-tenue">{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function FormMaterial({ material, existentes }: { material?: Material; existentes: Material[] }) {
  const nuevo = !material;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const unidades = useUnidades();
  const [codigo, setCodigo] = useState(material?.codigo ?? '');
  const [descripcion, setDescripcion] = useState(material?.descripcion ?? '');
  const [categoria, setCategoria] = useState(material?.categoria ?? '');
  const [especificacion, setEspecificacion] = useState(material?.especificacion ?? '');
  const [unidadBase, setUnidadBase] = useState(material?.unidad_base ?? '');
  const [minimo, setMinimo] = useState(material ? String(Number(material.stock_minimo)) : '0');
  const [alternas, setAlternas] = useState<FilaAlterna[]>(() => (material?.alternas ?? []).map((a) => ({ clave: nuevaClave(), unidad: a.unidad, factor: String(a.factor) })));
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(params.get('creado') === '1' ? 'Material agregado al catálogo. Ya aparece en los formularios de todos los proyectos.' : null);
  const [guardando, setGuardando] = useState(false);

  // El aviso de «creado» se muestra una vez.
  useEffect(() => {
    if (params.get('creado') === '1') setParams({}, { replace: true });
  }, [params, setParams]);

  const categorias = useMemo(() => [...new Set(existentes.map((m) => m.categoria))].sort((a, b) => a.localeCompare(b, 'es')), [existentes]);
  const [otraCategoria, setOtraCategoria] = useState(false);
  const usadas = new Set(alternas.map((a) => a.unidad));

  function validar(): string | null {
    if (!codigo.trim()) return 'Escribe el código del material.';
    if (!descripcion.trim()) return 'Escribe la descripción.';
    if (!unidadBase) return 'Elige la unidad base (en la que se cuenta la existencia).';
    const repetido = existentes.find((m) => m.id !== material?.id && m.codigo.trim().toLowerCase() === codigo.trim().toLowerCase());
    if (repetido) return `El código ${repetido.codigo} ya es de «${repetido.descripcion}».`;
    const min = leerNumero(minimo);
    if (min == null || min < 0) return 'La existencia mínima debe ser 0 o más.';
    for (const a of alternas) {
      if (!a.unidad) return 'Elige la unidad de cada presentación o quita la fila vacía.';
      if (a.unidad === unidadBase) return `«${a.unidad}» ya es la unidad base: no puede ser también una presentación.`;
      const f = leerNumero(a.factor);
      if (f == null || f <= 0) return `Indica cuántos ${unidadBase} trae 1 ${a.unidad}.`;
    }
    if (new Set(alternas.map((a) => a.unidad)).size !== alternas.length) return 'Hay una presentación repetida.';
    return null;
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setAviso(null);
    const problema = validar();
    if (problema) return setError(problema);
    setError(null);
    setGuardando(true);
    const datos = {
      codigo: codigo.trim(),
      descripcion: descripcion.trim(),
      categoria: categoria.trim() || 'General',
      especificacion: especificacion.trim() || null,
      unidad_base: unidadBase,
      stock_minimo: leerNumero(minimo)!,
    };
    try {
      let id = material?.id;
      if (nuevo) {
        const { data, error: err } = await supabase.from('materiales').insert(datos).select('id').single();
        if (err) throw err;
        id = data.id;
      } else {
        const { error: err } = await supabase.from('materiales').update(datos).eq('id', id!).select('id').single();
        if (err) throw err;
      }
      // Presentaciones: se borran las quitadas y se guardan las nuevas o cambiadas.
      const antes = new Map((material?.alternas ?? []).map((a) => [a.unidad, a.factor]));
      const quitar = [...antes.keys()].filter((u) => !alternas.some((a) => a.unidad === u) && u !== unidadBase);
      const guardarFilas = alternas
        .map((a) => ({ material_id: id!, unidad: a.unidad, factor: leerNumero(a.factor)! }))
        .filter((a) => antes.get(a.unidad) !== a.factor);
      try {
        if (quitar.length) {
          const { error: err } = await supabase.from('material_unidades').delete().eq('material_id', id!).in('unidad', quitar);
          if (err) throw err;
        }
        if (guardarFilas.length) {
          const { error: err } = nuevo
            ? await supabase.from('material_unidades').insert(guardarFilas)
            : await supabase.from('material_unidades').upsert(guardarFilas);
          if (err) throw err;
        }
      } catch (err) {
        await refrescarCatalogo(qc);
        if (nuevo) navigate(`/catalogo/materiales/${id}`, { replace: true });
        setError(`El material se guardó, pero no sus presentaciones de compra: ${mensajeDeError(err)}`);
        return;
      }
      await refrescarCatalogo(qc);
      if (nuevo) navigate(`/catalogo/materiales/${id}?creado=1`, { replace: true });
      else setAviso('Cambios guardados.');
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarActivo(activo: boolean) {
    setError(null);
    setAviso(null);
    setGuardando(true);
    const { error: err } = await supabase.from('materiales').update({ activo }).eq('id', material!.id).select('id').single();
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarCatalogo(qc);
    setAviso(activo ? 'Material activado: vuelve a aparecer en los formularios.' : 'Material desactivado: ya no aparece en los formularios, pero su historial se conserva.');
  }

  const listaUnidades = unidades.data ?? [];

  return (
    <form className="tarjeta grid gap-4 p-4" onSubmit={guardar}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        <label className="grid gap-1">
          <span className="etiqueta">Código</span>
          <input id="material-codigo" className="campo font-mono" required autoComplete="off" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Ej.: CAB-THHN-12" />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Descripción</span>
          <input id="material-descripcion" className="campo" required autoComplete="off" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} placeholder="Ej.: Cable THHN #12 negro" />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="etiqueta">Categoría</span>
          <select id="material-categoria" className="campo" value={otraCategoria ? OTRA : categoria}
            onChange={(e) => {
              if (e.target.value === OTRA) { setOtraCategoria(true); setCategoria(''); }
              else { setOtraCategoria(false); setCategoria(e.target.value); }
            }}>
            <option value="">Sin categoría (queda en General)</option>
            {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value={OTRA}>Otra categoría nueva…</option>
          </select>
          {otraCategoria && (
            <input aria-label="Nombre de la categoría nueva" className="campo" autoComplete="off" autoFocus value={categoria}
              onChange={(e) => setCategoria(e.target.value)} placeholder="Escribe la categoría nueva" />
          )}
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Especificación (opcional)</span>
          <input id="material-especificacion" className="campo" autoComplete="off" value={especificacion} onChange={(e) => setEspecificacion(e.target.value)} placeholder="Ej.: 600 V, cobre, marca de referencia" />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="etiqueta">Unidad base</span>
          <select id="material-unidad" className="campo" required value={unidadBase} onChange={(e) => setUnidadBase(e.target.value)} disabled={unidades.isPending}>
            <option value="">{unidades.isPending ? 'Cargando…' : 'Elige la unidad'}</option>
            {listaUnidades.map((u) => <option key={u.codigo} value={u.codigo}>{u.nombre} ({u.codigo})</option>)}
          </select>
          <span className="text-xs text-tenue">En esta unidad se cuenta la existencia. {nuevo ? '' : 'Solo se puede cambiar si el material todavía no tiene movimientos.'}</span>
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Existencia mínima por defecto{unidadBase && ` (en ${unidadBase})`}</span>
          <input id="material-minimo" className="campo" inputMode="decimal" autoComplete="off" value={minimo} onChange={(e) => setMinimo(e.target.value)} />
          <span className="text-xs text-tenue">Debajo de esta cantidad el material sale como «Bajo mínimo». 0 = sin aviso. Cada proyecto puede fijar el suyo desde Inventario.</span>
        </label>
      </div>

      <fieldset className="grid gap-2">
        <legend className="etiqueta">Presentaciones de compra (opcional)</legend>
        <p className="text-xs text-tenue">Para registrar en rollos, cajas u otra presentación. Ej.: 1 rollo = 100 m.</p>
        {alternas.map((a, i) => (
          <div key={a.clave} className="flex flex-wrap items-center gap-2">
            <span className="text-sm">1</span>
            <select aria-label={`Unidad de la presentación ${i + 1}`} className="campo w-auto min-w-32" value={a.unidad}
              onChange={(e) => setAlternas((ls) => ls.map((x) => (x.clave === a.clave ? { ...x, unidad: e.target.value } : x)))}>
              <option value="">Unidad…</option>
              {listaUnidades.filter((u) => u.codigo !== unidadBase && (u.codigo === a.unidad || !usadas.has(u.codigo))).map((u) => <option key={u.codigo} value={u.codigo}>{u.nombre}</option>)}
            </select>
            <span className="text-sm">=</span>
            <input aria-label={`Cantidad en unidad base de la presentación ${i + 1}`} className="campo w-28" inputMode="decimal" value={a.factor}
              onChange={(e) => setAlternas((ls) => ls.map((x) => (x.clave === a.clave ? { ...x, factor: e.target.value } : x)))} />
            <span className="text-sm text-tenue">{unidadBase || 'unidad base'}</span>
            <button type="button" className="text-sm text-tenue underline hover:text-error" onClick={() => setAlternas((ls) => ls.filter((x) => x.clave !== a.clave))}>Quitar</button>
          </div>
        ))}
        <div><button type="button" className="boton" onClick={() => setAlternas((ls) => [...ls, { clave: nuevaClave(), unidad: '', factor: '' }])}>＋ Agregar presentación</button></div>
      </fieldset>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div className="flex flex-wrap items-center gap-2">
        <button className="boton-principal" type="submit" disabled={guardando}>{guardando ? 'Guardando…' : nuevo ? 'Agregar material' : 'Guardar cambios'}</button>
        {nuevo && <Link to="/catalogo" className="boton">Cancelar</Link>}
        {!nuevo && (material!.activo ? (
          <button type="button" className="boton ml-auto" disabled={guardando} onClick={() => void cambiarActivo(false)}>Desactivar</button>
        ) : (
          <button type="button" className="boton ml-auto" disabled={guardando} onClick={() => void cambiarActivo(true)}>Activar</button>
        ))}
      </div>
      {!nuevo && material!.activo && <p className="text-xs text-tenue">Desactivar lo quita de los formularios sin borrar su historial. No se puede si aún hay existencia o pedidos abiertos con este material.</p>}
    </form>
  );
}

/** SKU y precios de lista por proveedor (solo referencia: el costo real sale de las entradas). */
function PreciosMaterial({ material, puedeEditar }: { material: Material; puedeEditar: boolean }) {
  const qc = useQueryClient();
  const precios = usePreciosMaterial(material.id, true);
  const proveedores = useProveedores();
  const [abierto, setAbierto] = useState(false);
  const [proveedorId, setProveedorId] = useState('');
  const [sku, setSku] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [editandoDescripcion, setEditandoDescripcion] = useState<{ id: string; texto: string } | null>(null);
  const [precio, setPrecio] = useState('');
  const [unidad, setUnidad] = useState(material.unidad_base);
  const [fecha, setFecha] = useState(hoySV());
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [borrando, setBorrando] = useState<string | null>(null);
  const unidadesMaterial = [material.unidad_base, ...material.alternas.map((a) => a.unidad)];

  async function agregar(e: FormEvent) {
    e.preventDefault();
    if (!proveedorId) return setError('Elige el proveedor.');
    const p = precio.trim() ? leerNumero(precio) : null;
    if (precio.trim() && (p == null || p < 0)) return setError('El precio debe ser un número igual o mayor que 0.');
    if (!sku.trim() && p == null && !descripcion.trim()) return setError('Escribe la descripción del proveedor, el SKU o el precio.');
    setError(null);
    setGuardando(true);
    const { error: err } = await supabase.from('material_proveedores').insert({
      material_id: material.id, proveedor_id: proveedorId, sku: sku.trim() || null, precio_lista: p, unidad, fecha_precio: fecha || null,
      descripcion_proveedor: descripcion.trim() || null,
    });
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    setAbierto(false);
    setProveedorId(''); setSku(''); setPrecio(''); setDescripcion('');
    await qc.invalidateQueries({ queryKey: ['catalogo', 'precios', material.id] });
  }

  async function guardarDescripcion(e: FormEvent) {
    e.preventDefault();
    if (!editandoDescripcion) return;
    setGuardando(true);
    setError(null);
    const { error: err } = await supabase.from('material_proveedores')
      .update({ descripcion_proveedor: editandoDescripcion.texto.trim() || null })
      .eq('id', editandoDescripcion.id);
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    setEditandoDescripcion(null);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['catalogo', 'precios', material.id] }),
      qc.invalidateQueries({ queryKey: ['descripciones-proveedor-oc'] }),
      qc.invalidateQueries({ queryKey: ['por-recoger'] }),
    ]);
  }

  async function borrar(id: string) {
    setError(null);
    const { error: err } = await supabase.from('material_proveedores').delete().eq('id', id);
    setBorrando(null);
    if (err) return setError(mensajeDeError(err));
    await qc.invalidateQueries({ queryKey: ['catalogo', 'precios', material.id] });
  }

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Proveedores, SKU y precio de lista <Llave /></h2>
        {puedeEditar && !abierto && !editandoDescripcion && <button className="boton" onClick={() => setAbierto(true)}>＋ Agregar</button>}
      </div>
      <p className="text-xs text-tenue">Solo como referencia para comprar. El costo del inventario sale de las entradas y compras registradas.</p>
      {abierto && (
        <form className="tarjeta grid gap-3 p-4" onSubmit={agregar}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1">
              <span className="etiqueta">Proveedor</span>
              <select id="precio-proveedor" className="campo" value={proveedorId} onChange={(e) => setProveedorId(e.target.value)}>
                <option value="">{proveedores.isPending ? 'Cargando…' : 'Elige el proveedor'}</option>
                {(proveedores.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="etiqueta">SKU o código del proveedor</span>
              <input id="precio-sku" className="campo font-mono" autoComplete="off" value={sku} onChange={(e) => setSku(e.target.value)} />
            </label>
          </div>
          <label className="grid gap-1">
            <span className="etiqueta">Descripción del proveedor (opcional)</span>
            <input className="campo" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1">
              <span className="etiqueta">Precio de lista (USD)</span>
              <input id="precio-valor" className="campo" inputMode="decimal" autoComplete="off" value={precio} onChange={(e) => setPrecio(e.target.value)} />
            </label>
            <label className="grid gap-1">
              <span className="etiqueta">Por</span>
              <select id="precio-unidad" className="campo" value={unidad} onChange={(e) => setUnidad(e.target.value)}>
                {unidadesMaterial.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="etiqueta">Fecha del precio</span>
              <input id="precio-fecha" className="campo" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </label>
          </div>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <div className="flex gap-2">
            <button className="boton-principal" type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" className="boton" onClick={() => { setAbierto(false); setError(null); }}>Cancelar</button>
          </div>
        </form>
      )}
      {!abierto && error && <Aviso tipo="error">{error}</Aviso>}
      {precios.isPending ? <Cargando /> : precios.isError ? <ErrorDeCarga error={precios.error} reintentar={() => void precios.refetch()} /> : precios.data.length === 0 ? (
        <Vacio titulo="Sin precios de referencia">{puedeEditar ? 'Agrega la descripción, el SKU o el precio de lista de cada proveedor.' : 'Compras todavía no ha registrado ninguno.'}</Vacio>
      ) : (
        <ul className="tarjeta divide-y divide-linea">
          {precios.data.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5">
              <span className="grid min-w-0">
                <span className="font-semibold">{p.proveedor?.nombre}</span>
                {puedeEditar && p.descripcion_proveedor && <span className="break-words text-sm">El proveedor lo llama: {p.descripcion_proveedor}</span>}
                <span className="text-sm text-tenue">{p.sku ? <span className="font-mono">{p.sku}</span> : 'Sin SKU'}{p.fecha_precio && ` · ${fmtFecha(p.fecha_precio)}`}</span>
              </span>
              <span className="flex items-center gap-3">
                <span className="num">{p.precio_lista != null ? `${fmtCostoUnitario(Number(p.precio_lista))} / ${p.unidad ?? material.unidad_base}` : '—'}</span>
                {puedeEditar && !abierto && !editandoDescripcion && (
                  <button className="text-sm underline" onClick={() => {
                    setBorrando(null);
                    setError(null);
                    setEditandoDescripcion({ id: p.id, texto: p.descripcion_proveedor ?? '' });
                  }}>Editar descripción</button>
                )}
                {puedeEditar && !abierto && !editandoDescripcion && (borrando === p.id ? (
                  <span className="flex items-center gap-2 text-sm">
                    <button className="font-semibold text-error underline" onClick={() => void borrar(p.id)}>Sí, quitar</button>
                    <button className="text-tenue underline" onClick={() => setBorrando(null)}>No</button>
                  </span>
                ) : (
                  <button className="text-sm text-tenue underline hover:text-error" onClick={() => setBorrando(p.id)}>Quitar</button>
                ))}
              </span>
              {editandoDescripcion?.id === p.id && (
                <form className="grid w-full gap-2" onSubmit={(e) => void guardarDescripcion(e)}>
                  <label className="grid gap-1">
                    <span className="etiqueta">Descripción del proveedor</span>
                    <input className="campo" autoFocus value={editandoDescripcion.texto} disabled={guardando}
                      onChange={(e) => setEditandoDescripcion({ id: p.id, texto: e.target.value })} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className="boton-principal" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar descripción'}</button>
                    <button type="button" className="boton" disabled={guardando}
                      onClick={() => { setEditandoDescripcion(null); setError(null); }}>Cancelar</button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
