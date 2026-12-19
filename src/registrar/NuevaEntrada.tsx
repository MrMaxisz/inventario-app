import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, type Enums } from '../lib/supabase';
import { useExistencias, useMateriales, type MaterialCatalogo } from '../lib/catalogo';
import { subirComprobante } from '../lib/fotos';
import { mensajeDeError } from '../lib/errores';
import { fmtCantidad } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { CABECERA_CLAVE_ENVIO, useClaveEnvio } from '../lib/claveEnvio';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { LineasMaterial, cantidadBase, leerNumero, type Linea } from './LineasMaterial';
import { SelectorMaterial } from './SelectorMaterial';
import { SelectorProveedor } from './SelectorProveedor';
import { CampoFoto, type FotoLista } from './CampoFoto';
import { numeroRequisicion } from '../requisiciones/comun';
import { clavePorRecoger, useDescripcionesProveedor } from '../recepcion/api';
import { TIPOS_DIFERENCIA, type TipoDiferencia } from '../recepcion/diferencias';

const DOCUMENTOS: { valor: Enums['tipo_documento']; nombre: string }[] = [
  { valor: 'ccf', nombre: 'CCF' },
  { valor: 'factura', nombre: 'Factura' },
  { valor: 'remision', nombre: 'Remisión / nota de envío' },
  { valor: 'ticket', nombre: 'Ticket' },
  { valor: 'otro', nombre: 'Otro' },
];

type LineaReq = {
  id: string;
  material_id: string;
  cantidad: number;
  unidad: string;
  factor: number;
  pendienteBase: number;
  frente: string | null;
};

type RequisicionComprada = {
  id: string;
  numero: number;
  titulo: string;
  numero_oc: string | null;
  proveedor_id: string | null;
  proveedor: string | null;
  lineas: LineaReq[];
};

let contador = 0;
const nuevaClave = () => `l${++contador}`;

/** Requisiciones compradas del proyecto con lo que falta recibir de cada línea. */
function useRequisicionesCompradas(proyectoId: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['requisiciones', proyectoId, 'compradas'],
    enabled: habilitado,
    queryFn: async (): Promise<RequisicionComprada[]> => {
      const { data, error } = await supabase
        .from('requisiciones')
        .select(`id, numero, titulo, numero_oc, proveedor_id, proveedor:proveedores(nombre),
          lineas:requisicion_lineas(id, material_id, cantidad, unidad, factor, cantidad_base, cantidad_comprada_base,
            frente:frentes(nombre), recibido:movimiento_lineas(delta_base))`)
        .eq('proyecto_id', proyectoId)
        .eq('estado', 'comprada')
        .order('numero', { ascending: false });
      if (error) throw error;
      return data.map((r) => ({
        id: r.id,
        numero: r.numero,
        titulo: r.titulo,
        numero_oc: r.numero_oc,
        proveedor_id: r.proveedor_id,
        proveedor: r.proveedor?.nombre ?? null,
        lineas: r.lineas.map((l) => {
          const pedido = Number(l.cantidad_comprada_base ?? l.cantidad_base);
          const recibido = l.recibido.reduce((s, m) => s + Number(m.delta_base), 0);
          return {
            id: l.id,
            material_id: l.material_id,
            cantidad: Number(l.cantidad),
            unidad: l.unidad,
            factor: Number(l.factor),
            pendienteBase: Math.round((pedido - recibido) * 10_000) / 10_000,
            frente: l.frente?.nombre ?? null,
          };
        }),
      }));
    },
  });
}

export function NuevaEntrada() {
  const proyecto = useProyecto();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const enLinea = useEnLinea();
  const envio = useClaveEnvio();
  const [params] = useSearchParams();

  const materiales = useMateriales();
  const existencias = useExistencias(proyecto.id);
  const requisiciones = useRequisicionesCompradas(proyecto.id, proyecto.permisos.bodega);
  useCambiosEnVivo(proyecto.permisos.bodega ? proyecto.id : undefined, ['saldos', 'requisiciones', 'movimientos'], [['inventario', proyecto.id], ['requisiciones', proyecto.id]]);

  const [requisicionId, setRequisicionId] = useState('');
  const [proveedorId, setProveedorId] = useState('');
  const [docTipo, setDocTipo] = useState<Enums['tipo_documento']>('ccf');
  const [docNumero, setDocNumero] = useState('');
  const [notas, setNotas] = useState('');
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [foto, setFoto] = useState<FotoLista | null>(null);
  const [paso, setPaso] = useState<'editando' | 'subiendo' | 'guardando'>('editando');
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);
  // Si la base rechaza el registro, se reintenta con la misma foto ya subida.
  const fotoSubida = useRef<{ blob: Blob; ruta: string } | null>(null);
  const preseleccion = useRef(false);

  const porId = useMemo(() => new Map((materiales.data ?? []).map((m) => [m.id, m])), [materiales.data]);
  const requisicion = requisiciones.data?.find((r) => r.id === requisicionId) ?? null;
  const ocupado = paso !== 'editando';

  function elegirRequisicion(id: string) {
    setRequisicionId(id);
    const req = requisiciones.data?.find((r) => r.id === id);
    if (!req) {
      setLineas((ls) => ls.map((l) => ({ ...l, reqLinea: undefined, diferencia: undefined })));
      return;
    }
    if (req.proveedor_id) setProveedorId(req.proveedor_id);
    const deOC: Linea[] = req.lineas
      .filter((l) => l.pendienteBase > 0 && porId.has(l.material_id))
      .map((l) => ({
        clave: nuevaClave(),
        material: porId.get(l.material_id)!,
        cantidad: String(Math.round((l.pendienteBase / l.factor) * 10_000) / 10_000),
        unidad: l.unidad,
        costo: '',
        reqLinea: { id: l.id },
      }));
    setLineas(deOC);
  }

  // Abrir con ?requisicion=<id> (desde la pantalla de requisiciones).
  const reqParam = params.get('requisicion');
  useEffect(() => {
    if (preseleccion.current || !reqParam || !requisiciones.data || !materiales.data) return;
    preseleccion.current = true;
    if (requisiciones.data.some((r) => r.id === reqParam)) elegirRequisicion(reqParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqParam, requisiciones.data, materiales.data]);

  function agregarMaterial(m: MaterialCatalogo) {
    // Si el material está en la OC y aún no se agregó, se liga a su línea.
    const deOC = pendientesDeAgregar.find((l) => l.material_id === m.id);
    setLineas((ls) => [
      ...ls,
      {
        clave: nuevaClave(),
        material: m,
        cantidad: '',
        unidad: deOC?.unidad ?? m.unidades[m.unidades.length > 1 ? 1 : 0]!.unidad,
        costo: '',
        reqLinea: deOC ? { id: deOC.id } : undefined,
      },
    ]);
  }

  const lineasReq = new Map(requisicion?.lineas.map((l) => [l.id, l]) ?? []);
  const idsMateriales = [...new Set(lineas.map((l) => l.material.id))].sort();
  const nombresProveedor = useDescripcionesProveedor(requisicion?.id ?? '', proveedorId, idsMateriales, proyecto.permisos.bodega);

  function sugerirDiferencia(l: Linea): TipoDiferencia | undefined {
    if (!requisicion) return;
    if (!l.reqLinea) return 'material_distinto';
    const base = cantidadBase(l);
    const pendiente = Math.max(lineasReq.get(l.reqLinea.id)?.pendienteBase ?? 0, 0);
    if (base == null || base === pendiente) return;
    return base < pendiente ? 'faltante' : 'sobrante';
  }

  function cambiarDiferencia(l: Linea, cambio: Linea['diferencia']) {
    setLineas((actuales) => actuales.map((actual) => actual.clave === l.clave ? { ...actual, diferencia: cambio } : actual));
  }
  const asignadas = new Set(lineas.map((l) => l.reqLinea?.id));
  const pendientesDeAgregar = requisicion?.lineas.filter((l) => l.pendienteBase > 0 && !asignadas.has(l.id)) ?? [];
  const excluir = new Set(lineas.map((l) => l.material.id));
  pendientesDeAgregar.forEach((l) => excluir.delete(l.material_id));
  const totalDiferencias = requisicion ? lineas.filter((l) => l.diferencia || sugerirDiferencia(l)).length : 0;
  const necesitaNumero = !requisicion?.numero_oc;

  const faltantes: string[] = [];
  if (requisicionId && !requisicion) faltantes.push('una requisición que siga comprada');
  if (!proveedorId) faltantes.push('el proveedor');
  if (necesitaNumero && !docNumero.trim()) faltantes.push('el número de documento');
  if (lineas.length === 0) faltantes.push('al menos un material');
  if (lineas.some((l) => (leerNumero(l.cantidad) ?? 0) <= 0)) faltantes.push('las cantidades');
  if (proyecto.permisos.verCostos && lineas.some((l) => l.costo.trim() !== '' && (leerNumero(l.costo) ?? -1) < 0)) faltantes.push('costos válidos');
  if (!foto) faltantes.push('la foto del comprobante');

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setIntento(true);
    setError(null);
    if (faltantes.length > 0 || !foto) return;
    if (!enLinea) {
      setError('Sin conexión: no se pudo guardar. Revisa tu internet e inténtalo de nuevo.');
      return;
    }
    try {
      let ruta = fotoSubida.current?.blob === foto.blob ? fotoSubida.current.ruta : null;
      if (!ruta) {
        setPaso('subiendo');
        ruta = await subirComprobante(proyecto.id, foto.blob);
        fotoSubida.current = { blob: foto.blob, ruta };
      }
      setPaso('guardando');
      const { data: movimientoId, error: errorRpc } = await supabase.rpc('registrar_entrada', {
        p_proyecto: proyecto.id,
        p_proveedor: proveedorId,
        p_documento_tipo: docTipo,
        p_documento_numero: docNumero.trim(),
        p_comprobante_ruta: ruta,
        p_lineas: lineas.map((l) => ({
          material_id: l.material.id,
          cantidad: leerNumero(l.cantidad),
          unidad: l.unidad,
          ...(proyecto.permisos.verCostos && l.costo.trim() ? { costo_unitario: leerNumero(l.costo) } : {}),
          ...(l.reqLinea ? { requisicion_linea_id: l.reqLinea.id } : {}),
          ...(requisicion && l.diferencia ? {
            diferencia_tipo: l.diferencia.tipo ?? sugerirDiferencia(l) ?? 'otro',
            descripcion_hoja: l.diferencia.descripcionHoja?.trim(),
            diferencia_nota: l.diferencia.nota?.trim(),
          } : {}),
        })),
        ...(requisicion ? { p_requisicion: requisicion.id } : {}),
        ...(notas.trim() ? { p_notas: notas.trim() } : {}),
      }).setHeader(CABECERA_CLAVE_ENVIO, envio.clave);
      if (errorRpc) throw errorRpc;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
        queryClient.invalidateQueries({ queryKey: ['movimientos', proyecto.id] }),
        queryClient.invalidateQueries({ queryKey: ['requisiciones', proyecto.id] }),
        queryClient.invalidateQueries({ queryKey: clavePorRecoger(proyecto.id) }),
        queryClient.invalidateQueries({ queryKey: ['inicio', proyecto.id] }),
      ]);
      navigate(`/p/${proyecto.id}/movimientos/${movimientoId}`, { state: { recien: true } });
    } catch (err) {
      setError(mensajeDeError(err));
      setPaso('editando');
    }
  }

  if (!proyecto.permisos.bodega || proyecto.estado !== 'activo') {
    return (
      <div className="mx-auto grid max-w-md gap-4">
        <Vacio titulo="No puedes registrar entradas aquí">
          {proyecto.estado !== 'activo' ? 'El proyecto está archivado: solo se puede consultar.' : 'Solo el bodeguero o el residente del proyecto registran entradas.'}
        </Vacio>
        <Link to={`/p/${proyecto.id}/inventario`} className="boton">Volver al inventario</Link>
      </div>
    );
  }
  if (materiales.isPending || requisiciones.isPending) return <Cargando />;
  if (materiales.isError) return <ErrorDeCarga error={materiales.error} reintentar={() => void materiales.refetch()} />;
  if (requisiciones.isError) return <ErrorDeCarga error={requisiciones.error} reintentar={() => void requisiciones.refetch()} />;

  return (
    <form className="grid gap-5" onSubmit={(e) => void guardar(e)} noValidate>
      <div className="grid gap-1">
        {reqParam
          ? <Link to={`/p/${proyecto.id}/requisiciones/${reqParam}`} className="text-sm text-tenue hover:text-tinta">← Requisición</Link>
          : <Link to={`/p/${proyecto.id}/inventario`} className="text-sm text-tenue hover:text-tinta">← Inventario</Link>}
        <h1 className="text-2xl font-bold">Nueva entrada</h1>
        <p className="text-sm text-tenue">Material que llega a la bodega del proyecto. Se registra a tu nombre, con fecha y hora.</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-4">
          <section className="tarjeta grid gap-3 p-4">
            <label className="grid gap-1">
              <span className="etiqueta">¿Viene de una requisición comprada?</span>
              <select className="campo" value={requisicionId} disabled={ocupado} onChange={(e) => elegirRequisicion(e.target.value)}>
                <option value="">No, es una entrada sin requisición</option>
                {requisiciones.data!.map((r) => (
                  <option key={r.id} value={r.id}>
                    {numeroRequisicion(r.numero)} · {r.numero_oc ?? 'sin OC'} · {r.proveedor ?? 'sin proveedor'} · {r.titulo}
                  </option>
                ))}
              </select>
              {requisiciones.data!.length === 0 && <span className="text-xs text-tenue">No hay requisiciones compradas pendientes de recibir en este proyecto.</span>}
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <SelectorProveedor valor={proveedorId} cambiar={setProveedorId} deshabilitado={ocupado} bloqueado={!!requisicion?.proveedor_id} />
              <div className="grid gap-1">
                <span className="etiqueta">Documento</span>
                <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-2">
                  <select className="campo" aria-label="Tipo de documento" value={docTipo} disabled={ocupado} onChange={(e) => setDocTipo(e.target.value as Enums['tipo_documento'])}>
                    {DOCUMENTOS.map((d) => <option key={d.valor} value={d.valor}>{d.nombre}</option>)}
                  </select>
                  <input
                    className={`campo ${intento && necesitaNumero && !docNumero.trim() ? 'border-error' : ''}`}
                    aria-label="Número de documento"
                    placeholder={necesitaNumero ? 'Número' : 'Número (opcional)'}
                    value={docNumero}
                    disabled={ocupado}
                    onChange={(e) => setDocNumero(e.target.value)}
                  />
                </div>
                {requisicion?.numero_oc && <span className="text-xs text-tenue">Orden de compra {requisicion.numero_oc}.</span>}
              </div>
            </div>
          </section>

          <section className="grid gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-semibold">Materiales recibidos</h2>
              {lineas.length > 0 && <span className="text-sm text-tenue">{lineas.length} {lineas.length === 1 ? 'material' : 'materiales'}</span>}
            </div>
            <LineasMaterial
              lineas={lineas}
              cambiar={setLineas}
              mostrarCosto={proyecto.permisos.verCostos}
              deshabilitado={ocupado}
              info={(l) => {
                const rl = l.reqLinea ? lineasReq.get(l.reqLinea.id) : null;
                const descripcion = nombresProveedor.data?.get(l.material.id);
                const hay = existencias.data?.get(l.material.id);
                return <>
                  {descripcion && <span className="block">El proveedor lo llama: {descripcion}</span>}
                  {rl ? <>
                    {rl.frente && <span className="block">Frente: {rl.frente}</span>}
                    Pendiente <b className="num text-tinta">{fmtCantidad(Math.max(rl.pendienteBase, 0) / rl.factor, rl.unidad, true)}</b>
                  </> : hay != null && <>Hay {fmtCantidad(hay, l.material.unidad_base)}</>}
                </>;
              }}
              ayudaCosto={(l) => (l.reqLinea ? 'Vacío = precio de la OC' : 'Vacío = costo estimado; Compras lo completa')}
              aviso={(l) => {
                if (!requisicion) return null;
                const sugerido = sugerirDiferencia(l);
                const detalle = l.diferencia;
                if (!sugerido && !detalle) return (
                  <button type="button" className="boton justify-self-start" disabled={ocupado}
                    onClick={() => cambiarDiferencia(l, {})}>Hay una diferencia</button>
                );
                return (
                  <fieldset className="grid gap-2 rounded-md border border-linea p-3" disabled={ocupado}>
                    <legend className="px-1 text-sm font-semibold">Diferencia con la OC</legend>
                    <label className="grid gap-1">
                      <span className="etiqueta">Tipo de diferencia</span>
                      <select className="campo" value={detalle?.tipo ?? sugerido ?? 'otro'}
                        onChange={(e) => cambiarDiferencia(l, { ...detalle, tipo: e.target.value as TipoDiferencia })}>
                        {Object.entries(TIPOS_DIFERENCIA).map(([tipo, nombre]) => <option key={tipo} value={tipo}>{nombre}</option>)}
                      </select>
                    </label>
                    <label className="grid gap-1">
                      <span className="etiqueta">Cómo viene en la hoja del proveedor (opcional)</span>
                      <input className="campo" value={detalle?.descripcionHoja ?? ''}
                        onChange={(e) => cambiarDiferencia(l, { ...detalle, descripcionHoja: e.target.value })} />
                    </label>
                    <label className="grid gap-1">
                      <span className="etiqueta">Nota (opcional)</span>
                      <textarea className="campo" value={detalle?.nota ?? ''}
                        onChange={(e) => cambiarDiferencia(l, { ...detalle, nota: e.target.value })} />
                    </label>
                    {detalle && !sugerido && <button type="button" className="boton justify-self-start"
                      onClick={() => cambiarDiferencia(l, undefined)}>Quitar diferencia</button>}
                  </fieldset>
                );
              }}
            />
            {nombresProveedor.isError && <p className="text-sm text-tenue">
              No se pudieron consultar los nombres del proveedor.{' '}
              <button type="button" className="underline" onClick={() => void nombresProveedor.refetch()}>Reintentar</button>
            </p>}
            <SelectorMaterial
              materiales={materiales.data!}
              excluir={excluir}
              existencias={existencias.data}
              alElegir={agregarMaterial}
              etiqueta={requisicion && pendientesDeAgregar.length === 0 ? 'Agregar material fuera de la OC' : 'Agregar material'}
            />
          </section>

          <label className="grid gap-1">
            <span className="etiqueta">Notas (opcional)</span>
            <textarea className="campo min-h-20" value={notas} disabled={ocupado} onChange={(e) => setNotas(e.target.value)} placeholder="Ej.: llegó un rollo golpeado, se recibió igual." />
          </label>
        </div>

        <aside className="grid content-start gap-3 xl:sticky xl:top-4">
          <CampoFoto etiqueta="Foto del comprobante (obligatoria)" foto={foto} cambiar={setFoto} deshabilitado={ocupado} />
          {totalDiferencias > 0 && <Aviso tipo="alerta">
            {totalDiferencias} {totalDiferencias === 1 ? 'línea con diferencia' : 'líneas con diferencia'}: se avisará al supervisor general y a Compras para revisarlas.
          </Aviso>}
          {intento && faltantes.length > 0 && <Aviso tipo="error">Falta: {faltantes.join(', ')}.</Aviso>}
          {error && <Aviso tipo="error">{error}</Aviso>}
          {!enLinea && <Aviso tipo="error">Sin conexión. Cuando vuelva el internet podrás guardar; no se guarda nada en el teléfono.</Aviso>}
          <button type="submit" className="boton-principal w-full py-3" disabled={ocupado || !enLinea}>
            {paso === 'subiendo' ? 'Subiendo foto…' : paso === 'guardando' ? 'Guardando…' : 'Guardar entrada'}
          </button>
        </aside>
      </div>
    </form>
  );
}
