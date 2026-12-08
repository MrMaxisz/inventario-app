import { useEffect, useRef, useState } from 'react';
import { SelectorPartida } from '../presupuesto/Partidas';
import { useFrentes } from '../frentes/api';
import { SelectorFrente } from '../frentes/SelectorFrente';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, type Tablas } from '../lib/supabase';
import { useExistencias, useMateriales, type MaterialCatalogo } from '../lib/catalogo';
import { mensajeDeError } from '../lib/errores';
import { fmtCantidad, hoySV } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { useSesion } from '../auth/sesion';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { LineasMaterial, leerNumero, type Linea } from '../registrar/LineasMaterial';
import { SelectorMaterial } from '../registrar/SelectorMaterial';
import { numeroRequisicion, puedeCrearRequisicion } from './comun';

let contador = 0;
const nuevaClave = () => `n${++contador}`;

/**
 * Proyecto, factor y cantidad base los completa un trigger en la base (y la app
 * no tiene permiso de escribirlos), pero los tipos generados los piden.
 */
type DatosLinea = { material_id: string; cantidad: number; unidad: string; frente_id: string | null };

const nuevaLinea = (requisicion_id: string, datos: DatosLinea) =>
  ({ requisicion_id, ...datos }) as Tablas['requisicion_lineas']['Insert'];

type Original = { id: string; numero: number; lineas: Map<string, DatosLinea> };

/**
 * Crea una requisición nueva o edita un borrador propio. Se guarda como
 * borrador o se envía a Compras; después de enviarla ya no se edita.
 */
export function EditarRequisicion() {
  const { requisicionId } = useParams();
  const proyecto = useProyecto();
  const { perfil } = useSesion();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const enLinea = useEnLinea();
  const materiales = useMateriales();
  const existencias = useExistencias(proyecto.id);
  const frentes = useFrentes(proyecto.id);
  const raiz = `/p/${proyecto.id}`;
  // «Crear una nueva a partir de esta» (desde una requisición rechazada).
  const estadoNav = useLocation().state as { copia?: string } | null;
  const copia = requisicionId ? undefined : estadoNav?.copia;
  const fuente = requisicionId ?? copia;

  // Borrador que se edita, o requisición que se copia.
  const borrador = useQuery({
    queryKey: ['requisiciones', proyecto.id, 'detalle', fuente, 'editar'],
    enabled: !!fuente,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('requisiciones')
        .select('id, numero, estado, titulo, necesaria_para, notas, partida_id, creado_por, motivo_rechazo, lineas:requisicion_lineas(id, material_id, cantidad, unidad, frente_id)')
        .eq('id', fuente!)
        .eq('proyecto_id', proyecto.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [titulo, setTitulo] = useState('');
  const [necesaria, setNecesaria] = useState('');
  const [notas, setNotas] = useState('');
  const [partida, setPartida] = useState('');
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [paso, setPaso] = useState<'editando' | 'guardando' | 'enviando'>('editando');
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);
  // Lo que ya está guardado en la base: se usa para saber qué líneas cambiar.
  const original = useRef<Original | null>(null);
  const cargado = useRef(false);

  useEffect(() => {
    if (cargado.current || !borrador.data || !materiales.data || (copia && frentes.isPending)) return;
    cargado.current = true;
    const r = borrador.data;
    const porId = new Map(materiales.data.map((m) => [m.id, m]));
    setTitulo(r.titulo);
    // Al copiar, una fecha que ya pasó no sirve.
    setNecesaria(r.necesaria_para && (requisicionId || r.necesaria_para >= hoySV()) ? r.necesaria_para : '');
    setNotas(r.notas ?? '');
    setPartida(r.partida_id ?? '');
    setLineas(
      r.lineas
        .filter((l) => porId.has(l.material_id))
        .map((l) => ({
          clave: requisicionId ? l.id : nuevaClave(),
          material: porId.get(l.material_id)!,
          cantidad: String(Number(l.cantidad)),
          unidad: l.unidad,
          costo: '',
          frenteId: requisicionId || frentes.data?.some((f) => f.id === l.frente_id && f.activo) ? l.frente_id ?? '' : '',
        })),
    );
    if (!requisicionId) return; // copia: se guardará como requisición nueva
    original.current = {
      id: r.id,
      numero: r.numero,
      lineas: new Map(r.lineas.map((l) => [l.id, { material_id: l.material_id, cantidad: Number(l.cantidad), unidad: l.unidad, frente_id: l.frente_id }])),
    };
  }, [borrador.data, copia, frentes.data, frentes.isPending, materiales.data, requisicionId]);

  const ocupado = paso !== 'editando';
  const hoy = hoySV();

  function agregarMaterial(m: MaterialCatalogo) {
    // Se propone la presentación más grande (rollo, caja…), que es como se compra.
    const unidad = m.unidades[m.unidades.length > 1 ? 1 : 0]!.unidad;
    setLineas((ls) => [...ls, { clave: nuevaClave(), material: m, cantidad: '', unidad, costo: '' }]);
  }

  const faltantes: string[] = [];
  if (!titulo.trim()) faltantes.push('el título');
  if (necesaria && necesaria < hoy) faltantes.push('una fecha que no haya pasado');
  if (lineas.some((l) => (leerNumero(l.cantidad) ?? 0) <= 0)) faltantes.push('las cantidades');

  /** Guarda encabezado y líneas. Devuelve el id de la requisición. */
  async function guardarEnBase(): Promise<string> {
    const encabezado = { titulo: titulo.trim(), necesaria_para: necesaria || null, notas: notas.trim() || null, ...(partida ? { partida_id: partida } : {}) };
    let id = original.current?.id;
    if (!id) {
      const { data, error: e } = await supabase.from('requisiciones').insert({ proyecto_id: proyecto.id, ...encabezado }).select('id, numero').single();
      if (e) throw e;
      id = data.id;
      // Si algo falla después, el reintento edita esta misma requisición en vez de crear otra.
      original.current = { id, numero: data.numero, lineas: new Map() };
    } else {
      const { error: e } = await supabase.from('requisiciones').update(encabezado).eq('id', id);
      if (e) throw e;
    }

    const antes = original.current!.lineas;
    const quitar = [...antes.keys()].filter((k) => !lineas.some((l) => l.clave === k));
    if (quitar.length > 0) {
      const { error: e } = await supabase.from('requisicion_lineas').delete().in('id', quitar);
      if (e) throw e;
      quitar.forEach((k) => antes.delete(k));
    }
    for (const l of lineas) {
      const datos: DatosLinea = { material_id: l.material.id, cantidad: leerNumero(l.cantidad)!, unidad: l.unidad, frente_id: l.frenteId || null };
      const previa = antes.get(l.clave);
      if (previa) {
        if (previa.material_id === datos.material_id && previa.cantidad === datos.cantidad && previa.unidad === datos.unidad
          && previa.frente_id === datos.frente_id) continue;
        const { error: e } = await supabase.from('requisicion_lineas').update(datos).eq('id', l.clave);
        if (e) throw e;
        antes.set(l.clave, datos);
      } else {
        const { data, error: e } = await supabase.from('requisicion_lineas').insert(nuevaLinea(id, datos)).select('id').single();
        if (e) throw e;
        // La línea ya existe en la base: desde ahora se edita por su id.
        antes.set(data.id, datos);
        l.clave = data.id;
      }
    }
    return id;
  }

  async function guardar(enviar: boolean) {
    setIntento(true);
    setError(null);
    if (faltantes.length > 0) return;
    if (enviar && lineas.length === 0) {
      setError('Agrega al menos un material para enviarla. Si aún no sabes qué pedir, guárdala como borrador.');
      return;
    }
    if (!enLinea) {
      setError('Sin conexión: no se pudo guardar. Revisa tu internet e inténtalo de nuevo.');
      return;
    }
    setPaso(enviar ? 'enviando' : 'guardando');
    try {
      const id = await guardarEnBase();
      if (enviar) {
        const { error: e } = await supabase.rpc('enviar_requisicion', { p_requisicion: id });
        if (e) throw e;
      }
      await queryClient.invalidateQueries({ queryKey: ['requisiciones', proyecto.id] });
      navigate(`${raiz}/requisiciones/${id}`, { state: { recien: enviar ? 'enviada' : 'guardada' } });
    } catch (err) {
      setLineas((ls) => [...ls]); // refleja las claves nuevas de las líneas ya guardadas
      setError(mensajeDeError(err));
      setPaso('editando');
    }
  }

  const volver = requisicionId ? `${raiz}/requisiciones/${requisicionId}` : `${raiz}/requisiciones`;

  if (!puedeCrearRequisicion(proyecto)) {
    return (
      <div className="mx-auto grid max-w-md gap-4">
        <Vacio titulo="No puedes crear requisiciones aquí">
          {proyecto.estado !== 'activo' ? 'El proyecto está archivado: solo se puede consultar.' : 'Las requisiciones las crean el residente o supervisor, el gerente, el bodeguero y el administrador del proyecto.'}
        </Vacio>
        <Link to={`${raiz}/requisiciones`} className="boton">Ver requisiciones</Link>
      </div>
    );
  }
  if (materiales.isPending || (fuente && borrador.isPending) || (copia && frentes.isPending)) return <Cargando />;
  if (materiales.isError) return <ErrorDeCarga error={materiales.error} reintentar={() => void materiales.refetch()} />;
  if (borrador.isError) return <ErrorDeCarga error={borrador.error} reintentar={() => void borrador.refetch()} />;
  if (requisicionId && (!borrador.data || borrador.data.estado !== 'borrador' || borrador.data.creado_por !== perfil?.id)) {
    return (
      <div className="mx-auto grid max-w-md gap-4">
        <Vacio titulo="Esta requisición ya no se puede editar">Solo su autor edita una requisición, y solo mientras está en borrador.</Vacio>
        <Link to={volver} className="boton">Ver la requisición</Link>
      </div>
    );
  }

  const titulo1 = original.current ? `Editar ${numeroRequisicion(original.current.numero)}` : 'Nueva requisición';

  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); void guardar(true); }} noValidate>
      <div className="grid gap-1">
        <Link to={volver} className="text-sm text-tenue hover:text-tinta">← {requisicionId ? 'Requisición' : 'Requisiciones'}</Link>
        <h1 className="text-2xl font-bold">{titulo1}</h1>
        <p className="text-sm text-tenue">Pide a Compras el material que necesita la obra. Puedes guardarla como borrador y enviarla después; una vez enviada ya no se edita.</p>
      </div>

      {copia && borrador.data && (
        <Aviso tipo="alerta">
          Copia de {numeroRequisicion(borrador.data.numero)}
          {borrador.data.motivo_rechazo ? <>, rechazada por: «{borrador.data.motivo_rechazo}». Ajusta lo necesario antes de enviarla.</> : '.'}
        </Aviso>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid content-start gap-4">
          <section className="tarjeta grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <label className="grid gap-1">
              <span className="etiqueta">Título</span>
              <input className={`campo ${intento && !titulo.trim() ? 'border-error' : ''}`} value={titulo} disabled={ocupado} maxLength={120}
                onChange={(e) => setTitulo(e.target.value)} placeholder="Ej.: Cable y tubería para nivel 3" />
            </label>
            <label className="grid gap-1">
              <span className="etiqueta">Se necesita para (opcional)</span>
              <input type="date" className={`campo ${intento && necesaria && necesaria < hoy ? 'border-error' : ''}`} value={necesaria} min={hoy} disabled={ocupado}
                onChange={(e) => setNecesaria(e.target.value)} />
            </label>
            <div className="sm:col-span-2">
              <SelectorPartida id="requisicion-partida" valor={partida} cambiar={setPartida} disabled={ocupado} />
            </div>
          </section>

          <section className="grid gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-semibold">Materiales que se piden</h2>
              {lineas.length > 0 && <span className="text-sm text-tenue">{lineas.length} {lineas.length === 1 ? 'material' : 'materiales'}</span>}
            </div>
            {frentes.isError && <ErrorDeCarga error={frentes.error} reintentar={() => void frentes.refetch()} />}
            <LineasMaterial
              lineas={lineas}
              cambiar={setLineas}
              mostrarCosto={false}
              deshabilitado={ocupado}
              extra={(l) => (
                <SelectorFrente frentes={frentes.data ?? []} valor={l.frenteId ?? ''}
                  cambiar={(frenteId) => setLineas((ls) => ls.map((actual) => actual.clave === l.clave ? { ...actual, frenteId } : actual))}
                  deshabilitado={ocupado || frentes.isPending || frentes.isError} />
              )}
              info={(l) => {
                const hay = existencias.data?.get(l.material.id);
                return hay != null ? <>hay {fmtCantidad(hay, l.material.unidad_base)}</> : null;
              }}
            />
            <SelectorMaterial
              materiales={materiales.data!}
              excluir={new Set(frentes.data?.some((f) => f.activo) ? [] : lineas.map((l) => l.material.id))}
              existencias={existencias.data}
              alElegir={agregarMaterial}
            />
          </section>

          <label className="grid gap-1">
            <span className="etiqueta">Notas para Compras (opcional)</span>
            <textarea className="campo min-h-20" value={notas} disabled={ocupado} maxLength={1000} onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej.: marca preferida, si se acepta un equivalente, dónde se entrega." />
          </label>
        </div>

        <aside className="grid content-start gap-3 xl:sticky xl:top-4">
          <Aviso>Compras la revisa: la aprueba o la rechaza con un motivo. Cuando registre la orden de compra, bodega podrá recibirla con una entrada.</Aviso>
          {intento && faltantes.length > 0 && <Aviso tipo="error">Falta: {faltantes.join(', ')}.</Aviso>}
          {error && <Aviso tipo="error">{error}</Aviso>}
          {!enLinea && <Aviso tipo="error">Sin conexión. Cuando vuelva el internet podrás guardar; no se guarda nada en el teléfono.</Aviso>}
          <button type="submit" className="boton-principal w-full py-3" disabled={ocupado || !enLinea}>
            {paso === 'enviando' ? 'Enviando…' : 'Enviar a Compras'}
          </button>
          <button type="button" className="boton w-full" disabled={ocupado || !enLinea} onClick={() => void guardar(false)}>
            {paso === 'guardando' ? 'Guardando…' : 'Guardar borrador'}
          </button>
        </aside>
      </div>
    </form>
  );
}
