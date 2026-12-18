import { useId, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useExistencias, useMateriales, type MaterialCatalogo } from '../lib/catalogo';
import { mensajeDeError } from '../lib/errores';
import { fmtCantidad, nombreRol } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { CABECERA_CLAVE_ENVIO, useClaveEnvio } from '../lib/claveEnvio';
import { useFrentes } from '../frentes/api';
import { SelectorFrente } from '../frentes/SelectorFrente';
import { useProyecto, type ProyectoActual } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { LineasMaterial, cantidadBase, leerNumero, type Linea } from './LineasMaterial';
import { SelectorMaterial } from './SelectorMaterial';

export type TipoSalida = 'salida' | 'devolucion' | 'traslado' | 'ajuste';

const TIPOS: { valor: TipoSalida; nombre: string; titulo: string; ayuda: string }[] = [
  { valor: 'salida', nombre: 'Salida', titulo: 'Nueva salida', ayuda: 'Material que se despacha a la obra. Resta del inventario y cuenta como consumo.' },
  { valor: 'devolucion', nombre: 'Devolución', titulo: 'Nueva devolución', ayuda: 'Material que regresa de la obra a la bodega. Suma al inventario y descuenta del consumo.' },
  { valor: 'traslado', nombre: 'Traslado', titulo: 'Nuevo traslado', ayuda: 'Material que sale hacia otra obra (allá confirman lo que llegó y les entra al mismo costo) o hacia la bodega de la empresa. Resta, pero no cuenta como consumo.' },
  { valor: 'ajuste', nombre: 'Ajuste', titulo: 'Nuevo ajuste', ayuda: 'Corrección por conteo físico, merma o faltante. Cada línea suma o resta.' },
];

/** Tipos que la persona puede registrar en el proyecto (la base vuelve a validar). */
export function tiposPermitidos(p: ProyectoActual): TipoSalida[] {
  if (p.estado !== 'activo') return [];
  const tipos: TipoSalida[] = [];
  if (p.permisos.bodega) tipos.push('salida', 'devolucion', 'traslado');
  if (p.permisos.ajustes) tipos.push('ajuste');
  return tipos;
}

const OTRA = '__otra__';
const BODEGA_EMPRESA = 'Bodega de la empresa';

let contador = 0;
const nuevaClave = () => `s${++contador}`;

function useEquipo(proyectoId: string) {
  return useQuery({
    queryKey: ['proyecto', proyectoId, 'equipo'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('proyecto_miembros')
        .select('usuario_id, rol, perfil:perfiles!proyecto_miembros_usuario_id_fkey(nombre, activo)')
        .eq('proyecto_id', proyectoId);
      if (error) throw error;
      return data
        .filter((m) => m.perfil?.activo && m.rol !== 'lectura')
        .map((m) => ({ id: m.usuario_id, nombre: m.perfil!.nombre, rol: m.rol }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    },
  });
}

/** Obras activas a las que se puede enviar (incluye las que la persona no ve). */
function useObrasDestino(proyectoId: string, activo: boolean) {
  return useQuery({
    queryKey: ['proyectos', 'destinos-traslado', proyectoId],
    enabled: activo,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('obras_para_traslado', { p_proyecto: proyectoId });
      if (error) throw error;
      return data;
    },
  });
}

export function NuevaSalida() {
  const proyecto = useProyecto();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const enLinea = useEnLinea();
  const envio = useClaveEnvio();
  const idDestinos = useId();
  const [params, setParams] = useSearchParams();

  const permitidos = tiposPermitidos(proyecto);
  const pedido = params.get('tipo') as TipoSalida | null;
  const tipo: TipoSalida | undefined = pedido && permitidos.includes(pedido) ? pedido : permitidos[0];
  const info = TIPOS.find((t) => t.valor === tipo);

  const materiales = useMateriales();
  const existencias = useExistencias(proyecto.id);
  const equipo = useEquipo(proyecto.id);
  const obras = useObrasDestino(proyecto.id, tipo === 'traslado');
  const usaFrente = tipo === 'salida' || tipo === 'devolucion';
  const frentes = useFrentes(proyecto.id, usaFrente);
  // Lo disponible se actualiza al instante si alguien más despacha a la vez.
  useCambiosEnVivo(proyecto.id, ['saldos'], [['inventario', proyecto.id]]);

  const [persona, setPersona] = useState('');
  const [personaNombre, setPersonaNombre] = useState('');
  const [destino, setDestino] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [frente, setFrente] = useState('');
  const [motivo, setMotivo] = useState('');
  const [modoElegido, setModoElegido] = useState<'obra' | 'fuera' | null>(null);
  const [obraDestino, setObraDestino] = useState('');
  const [notas, setNotas] = useState('');
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);

  const disponibles = existencias.data;
  /** true si la línea resta del inventario. */
  const resta = (l: Linea) => tipo === 'salida' || tipo === 'traslado' || (tipo === 'ajuste' && l.signo === -1);

  // En salidas y traslados solo se ofrecen materiales con existencia.
  const ofrecidos = useMemo(() => {
    const todos = materiales.data ?? [];
    if (tipo !== 'salida' && tipo !== 'traslado') return todos;
    return todos.filter((m) => (disponibles?.get(m.id) ?? 0) > 0);
  }, [materiales.data, disponibles, tipo]);

  function cambiarTipo(t: TipoSalida) {
    setParams({ tipo: t }, { replace: true });
    if (t !== tipo) setFrente('');
    setError(null);
    setIntento(false);
    // Las líneas se conservan; en ajuste empiezan restando (lo más común: faltante o merma).
    setLineas((ls) => ls.map((l) => ({ ...l, signo: t === 'ajuste' ? (l.signo ?? -1) : undefined })));
  }

  function agregarMaterial(m: MaterialCatalogo) {
    setLineas((ls) => [...ls, { clave: nuevaClave(), material: m, cantidad: '', unidad: m.unidad_base, costo: '', signo: tipo === 'ajuste' ? -1 : undefined }]);
  }

  function faltaStock(l: Linea): number | null {
    if (!resta(l) || !disponibles) return null;
    const base = cantidadBase(l);
    const hay = disponibles.get(l.material.id) ?? 0;
    return base != null && base > hay ? hay : null;
  }

  // Traslado: a otra obra de la app (con confirmación) o fuera de la app (bodega de la empresa).
  const modo = modoElegido ?? ((obras.data?.length ?? 0) > 0 ? 'obra' : 'fuera');
  const aObra = tipo === 'traslado' && modo === 'obra';
  const conPersona = tipo === 'salida' || tipo === 'devolucion';
  const conMotivo = tipo === 'traslado' || tipo === 'ajuste';
  const otraPersona = persona === OTRA;

  const faltantes: string[] = [];
  if (conPersona && !persona) faltantes.push(tipo === 'salida' ? 'quién retira' : 'quién devuelve');
  if (conPersona && otraPersona && !personaNombre.trim()) faltantes.push('el nombre de la persona');
  if (aObra && !obraDestino) faltantes.push('la obra que recibe');
  if (tipo !== 'ajuste' && !aObra && !destino.trim()) faltantes.push(tipo === 'salida' ? 'para qué' : tipo === 'devolucion' ? 'de dónde regresa' : 'a dónde va');
  if (conMotivo && !motivo.trim()) faltantes.push('el motivo');
  if (lineas.length === 0) faltantes.push('al menos un material');
  if (lineas.some((l) => (leerNumero(l.cantidad) ?? 0) <= 0)) faltantes.push('las cantidades');
  const sinStock = lineas.filter((l) => faltaStock(l) != null);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!tipo) return;
    setIntento(true);
    setError(null);
    if (faltantes.length > 0 || sinStock.length > 0) return;
    if (!enLinea) {
      setError('Sin conexión: no se pudo guardar. Revisa tu internet e inténtalo de nuevo.');
      return;
    }
    const p_lineas = lineas.map((l) => ({
      material_id: l.material.id,
      cantidad: (leerNumero(l.cantidad) ?? 0) * (tipo === 'ajuste' ? (l.signo ?? -1) : 1),
      unidad: l.unidad,
    }));
    const quien = conPersona
      ? otraPersona
        ? { p_persona_nombre: personaNombre.trim() }
        : { p_persona_usuario: persona }
      : {};
    const p_notas = notas.trim() || undefined;
    const p_frente = frente || undefined;
    setGuardando(true);
    try {
      if (aObra) {
        const { data, error: err } = await supabase.rpc('enviar_traslado', { p_proyecto: proyecto.id, p_destino: obraDestino, p_lineas, p_motivo: motivo.trim(), p_notas })
          .setHeader(CABECERA_CLAVE_ENVIO, envio.clave);
        if (err) throw err;
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
          queryClient.invalidateQueries({ queryKey: ['movimientos', proyecto.id] }),
          queryClient.invalidateQueries({ queryKey: ['traslados', proyecto.id] }),
        ]);
        navigate(`/p/${proyecto.id}/traslados/${data}`);
        return;
      }
      const respuesta =
        tipo === 'salida'
          ? await supabase.rpc('registrar_salida', { p_proyecto: proyecto.id, p_lineas, p_destino: destino.trim(), ...quien, p_ubicacion_obra: ubicacion.trim() || undefined, p_notas, p_frente }).setHeader(CABECERA_CLAVE_ENVIO, envio.clave)
          : tipo === 'devolucion'
            ? await supabase.rpc('registrar_devolucion', { p_proyecto: proyecto.id, p_lineas, p_destino: destino.trim(), ...quien, p_notas, p_frente }).setHeader(CABECERA_CLAVE_ENVIO, envio.clave)
            : tipo === 'traslado'
              ? await supabase.rpc('registrar_traslado', { p_proyecto: proyecto.id, p_lineas, p_destino: destino.trim(), p_motivo: motivo.trim(), p_notas }).setHeader(CABECERA_CLAVE_ENVIO, envio.clave)
              : await supabase.rpc('registrar_ajuste', { p_proyecto: proyecto.id, p_lineas, p_motivo: motivo.trim(), p_notas }).setHeader(CABECERA_CLAVE_ENVIO, envio.clave);
      if (respuesta.error) throw respuesta.error;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
        queryClient.invalidateQueries({ queryKey: ['movimientos', proyecto.id] }),
        queryClient.invalidateQueries({ queryKey: ['frentes', proyecto.id, 'estado'] }),
      ]);
      navigate(`/p/${proyecto.id}/movimientos/${respuesta.data}`, { state: { recien: true } });
    } catch (err) {
      setError(mensajeDeError(err));
      setGuardando(false);
      // Si otra persona despachó a la vez, se refresca lo disponible para mostrar cuánto hay.
      void queryClient.invalidateQueries({ queryKey: ['inventario', proyecto.id] });
    }
  }

  if (!tipo || !info) {
    return (
      <div className="mx-auto grid max-w-md gap-4">
        <Vacio titulo="No puedes registrar salidas aquí">
          {proyecto.estado !== 'activo' ? 'El proyecto está archivado: solo se puede consultar.' : 'Las salidas las registra el bodeguero o el residente; los ajustes, quien tiene ese permiso.'}
        </Vacio>
        <Link to={`/p/${proyecto.id}/inventario`} className="boton">Volver al inventario</Link>
      </div>
    );
  }
  if (materiales.isPending || existencias.isPending) return <Cargando />;
  if (materiales.isError) return <ErrorDeCarga error={materiales.error} reintentar={() => void materiales.refetch()} />;
  if (existencias.isError) return <ErrorDeCarga error={existencias.error} reintentar={() => void existencias.refetch()} />;

  const etiquetaBoton = aObra ? 'Enviar a la otra obra' : { salida: 'Confirmar salida', devolucion: 'Guardar devolución', traslado: 'Confirmar traslado', ajuste: 'Guardar ajuste' }[tipo];

  return (
    <form className="grid gap-5" onSubmit={(e) => void guardar(e)} noValidate>
      <div className="grid gap-1">
        <Link to={`/p/${proyecto.id}/inventario`} className="text-sm text-tenue hover:text-tinta">← Inventario</Link>
        <h1 className="text-2xl font-bold">{info.titulo}</h1>
        <p className="text-sm text-tenue">{info.ayuda}</p>
      </div>

      {permitidos.length > 1 && (
        <div className="fila-chips" role="tablist" aria-label="Tipo de registro">
          {TIPOS.filter((t) => permitidos.includes(t.valor)).map((t) => (
            <button
              key={t.valor}
              type="button"
              role="tab"
              aria-selected={tipo === t.valor}
              className={`chip ${tipo === t.valor ? 'chip-activo' : ''}`}
              disabled={guardando}
              onClick={() => cambiarTipo(t.valor)}
            >
              {t.nombre}
            </button>
          ))}
        </div>
      )}

      {/* Celular: datos, materiales y botón. PC: materiales a la izquierda; datos y botón a la derecha. */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
          <section className="tarjeta grid gap-3 p-4 xl:col-start-2 xl:row-start-1">
            {conPersona && (
              <div className="grid gap-1">
                <label className="etiqueta" htmlFor="persona">{tipo === 'salida' ? 'Quién retira' : 'Quién devuelve'}</label>
                <select
                  id="persona"
                  className={`campo ${intento && !persona ? 'border-error' : ''}`}
                  value={persona}
                  disabled={guardando || equipo.isPending}
                  onChange={(e) => setPersona(e.target.value)}
                >
                  <option value="">{equipo.isPending ? 'Cargando…' : 'Elige a la persona'}</option>
                  {equipo.data?.map((m) => <option key={m.id} value={m.id}>{m.nombre} · {nombreRol(m.rol)}</option>)}
                  <option value={OTRA}>Otra persona (sin usuario)…</option>
                </select>
                {otraPersona && (
                  <input
                    className={`campo ${intento && !personaNombre.trim() ? 'border-error' : ''}`}
                    placeholder="Nombre de quien retira (personal de campo)"
                    aria-label="Nombre de la persona"
                    value={personaNombre}
                    autoFocus
                    disabled={guardando}
                    onChange={(e) => setPersonaNombre(e.target.value)}
                  />
                )}
              </div>
            )}

            {tipo === 'traslado' && (
              <fieldset className="grid gap-2">
                <legend className="etiqueta mb-1">A dónde va</legend>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="A dónde va">
                  {([['obra', 'A otra obra'], ['fuera', 'Fuera de la app']] as const).map(([m, texto]) => (
                    <button key={m} type="button" role="radio" aria-checked={modo === m} disabled={guardando}
                      className={`chip ${modo === m ? 'chip-activo' : ''}`} onClick={() => setModoElegido(m)}>
                      {texto}
                    </button>
                  ))}
                </div>
                {aObra ? (
                  <>
                    <select className={`campo ${intento && !obraDestino ? 'border-error' : ''}`} aria-label="Obra que recibe"
                      value={obraDestino} disabled={guardando || obras.isPending} onChange={(e) => setObraDestino(e.target.value)}>
                      <option value="">{obras.isPending ? 'Cargando…' : 'Elige la obra que recibe'}</option>
                      {obras.data?.map((o) => <option key={o.id} value={o.id}>{o.codigo} · {o.nombre}</option>)}
                    </select>
                    {obras.isError && <ErrorDeCarga error={obras.error} reintentar={() => void obras.refetch()} />}
                    <p className="text-xs text-tenue">Sale de aquí al enviarlo. Entra a la otra obra cuando allá confirmen lo que llegó, al mismo costo.</p>
                  </>
                ) : (
                  <p className="text-xs text-tenue">Para la bodega de la empresa u otro lugar fuera de la app: solo resta de esta obra.</p>
                )}
              </fieldset>
            )}

            {tipo !== 'ajuste' && !aObra && (
              <label className="grid gap-1">
                <span className="etiqueta">{tipo === 'salida' ? 'Para qué' : tipo === 'devolucion' ? 'De dónde regresa o por qué' : 'A dónde va'}</span>
                <input
                  className={`campo ${intento && !destino.trim() ? 'border-error' : ''}`}
                  list={tipo === 'traslado' ? idDestinos : undefined}
                  placeholder={tipo === 'salida' ? 'Ej.: circuitos de alumbrado nivel 2' : tipo === 'devolucion' ? 'Ej.: sobró del tablero TD-2' : 'Bodega de la empresa u otro lugar'}
                  value={destino}
                  disabled={guardando}
                  onChange={(e) => setDestino(e.target.value)}
                />
                {tipo === 'traslado' && (
                  <datalist id={idDestinos}>
                    <option value={BODEGA_EMPRESA} />
                  </datalist>
                )}
              </label>
            )}

            {usaFrente && (
              <>
                <SelectorFrente frentes={frentes.data ?? []} valor={frente} cambiar={setFrente}
                  deshabilitado={guardando || frentes.isPending || frentes.isError} />
                {frentes.isError && <ErrorDeCarga error={frentes.error} reintentar={() => void frentes.refetch()} />}
              </>
            )}

            {tipo === 'salida' && (
              <label className="grid gap-1">
                <span className="etiqueta">Ubicación en obra (opcional)</span>
                <input className="campo" placeholder="Nivel, local, circuito…" value={ubicacion} disabled={guardando} onChange={(e) => setUbicacion(e.target.value)} />
              </label>
            )}

            {conMotivo && (
              <label className="grid gap-1">
                <span className="etiqueta">Motivo</span>
                <textarea
                  className={`campo min-h-20 ${intento && !motivo.trim() ? 'border-error' : ''}`}
                  placeholder={tipo === 'ajuste' ? 'Ej.: conteo físico del 30/11; faltan 3 m de cable.' : 'Ej.: sobrante al terminar el nivel 3.'}
                  value={motivo}
                  disabled={guardando}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </label>
            )}

            <label className="grid gap-1">
              <span className="etiqueta">Notas (opcional)</span>
              <textarea className="campo min-h-16" value={notas} disabled={guardando} onChange={(e) => setNotas(e.target.value)} />
            </label>
          </section>
          <section className="grid content-start gap-3 xl:col-start-1 xl:row-span-2 xl:row-start-1">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-semibold">Materiales</h2>
              {lineas.length > 0 && <span className="text-sm text-tenue">{lineas.length} {lineas.length === 1 ? 'material' : 'materiales'}</span>}
            </div>
            <LineasMaterial
              lineas={lineas}
              cambiar={setLineas}
              mostrarCosto={false}
              deshabilitado={guardando}
              info={(l) => {
                const hay = disponibles?.get(l.material.id) ?? 0;
                return <>disponible <b className="num text-tinta">{fmtCantidad(hay, l.material.unidad_base)}</b></>;
              }}
              extra={
                tipo === 'ajuste'
                  ? (l) => (
                      <div className="flex gap-2" role="radiogroup" aria-label={`Sentido del ajuste de ${l.material.descripcion}`}>
                        {([[-1, 'Resta (faltante o merma)'], [1, 'Suma (sobrante)']] as const).map(([s, texto]) => (
                          <button
                            key={s}
                            type="button"
                            role="radio"
                            aria-checked={l.signo === s}
                            className={`chip ${l.signo === s ? (s === -1 ? 'border-error font-semibold text-error' : 'border-ok font-semibold text-ok') : ''}`}
                            disabled={guardando}
                            onClick={() => setLineas((ls) => ls.map((x) => (x.clave === l.clave ? { ...x, signo: s } : x)))}
                          >
                            {texto}
                          </button>
                        ))}
                      </div>
                    )
                  : undefined
              }
              aviso={(l) => {
                const hay = faltaStock(l);
                return hay != null ? <Aviso tipo="error">Stock insuficiente: hay {fmtCantidad(hay, l.material.unidad_base)}.</Aviso> : null;
              }}
            />
            <SelectorMaterial
              materiales={ofrecidos}
              excluir={new Set(lineas.map((l) => l.material.id))}
              existencias={disponibles}
              alElegir={agregarMaterial}
            />
          </section>
          <div className="grid content-start gap-3 xl:col-start-2 xl:row-start-2">
          {intento && faltantes.length > 0 && <Aviso tipo="error">Falta: {faltantes.join(', ')}.</Aviso>}
          {intento && sinStock.length > 0 && <Aviso tipo="error">Hay materiales sin existencia suficiente. Baja la cantidad o quítalos.</Aviso>}
          {error && <Aviso tipo="error">{error}</Aviso>}
          {!enLinea && <Aviso tipo="error">Sin conexión. Cuando vuelva el internet podrás guardar; no se guarda nada en el teléfono.</Aviso>}
          <button type="submit" className="boton-principal w-full py-3" disabled={guardando || !enLinea}>
            {guardando ? 'Guardando…' : etiquetaBoton}
          </button>
          </div>
      </div>
    </form>
  );
}
