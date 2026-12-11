import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtCantidad, fmtCostoUnitario, fmtFecha } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { CABECERA_CLAVE_ENVIO, useClaveEnvio } from '../lib/claveEnvio';
import { refrescarCatalogo, useMaterialesCatalogo, useUnidades } from '../catalogo/api';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Llave, Pill, Vacio } from '../ui/Estados';
import { puedeCargarInicial } from './permiso';
import { MAX_FILAS, armarLote, descargarPlantilla, revisarArchivo, type FilaRevisada, type Revision } from './plantilla';

type Filtro = 'errores' | 'cargar' | 'nuevos' | 'omitidas' | 'todas';

function useCargasAnteriores(proyectoId: string) {
  return useQuery({
    queryKey: ['movimientos', proyectoId, 'cargas-iniciales'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('movimientos')
        .select('id, fecha')
        .eq('proyecto_id', proyectoId)
        .eq('tipo', 'carga_inicial')
        .order('fecha', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function CargaInicial() {
  const proyecto = useProyecto();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const envio = useClaveEnvio();
  const materiales = useMaterialesCatalogo();
  const unidades = useUnidades();
  const anteriores = useCargasAnteriores(proyecto.id);
  const entrada = useRef<HTMLInputElement>(null);

  const [archivo, setArchivo] = useState<string | null>(null);
  const [revision, setRevision] = useState<Revision | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [descargando, setDescargando] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verCostos = proyecto.permisos.verCostos;
  const raiz = `/p/${proyecto.id}`;

  const cuentas = useMemo(() => {
    const filas = revision?.filas ?? [];
    const conCantidad = filas.filter((f) => !f.omitida);
    return {
      errores: conCantidad.filter((f) => f.errores.length > 0).length,
      cargar: conCantidad.filter((f) => f.errores.length === 0).length,
      nuevos: conCantidad.filter((f) => f.errores.length === 0 && !f.material).length,
      omitidas: filas.filter((f) => f.omitida).length,
      todas: filas.length,
    };
  }, [revision]);

  const visibles = useMemo(() => {
    const filas = revision?.filas ?? [];
    switch (filtro) {
      case 'errores': return filas.filter((f) => !f.omitida && f.errores.length > 0);
      case 'cargar': return filas.filter((f) => !f.omitida && f.errores.length === 0);
      case 'nuevos': return filas.filter((f) => !f.omitida && f.errores.length === 0 && !f.material);
      case 'omitidas': return filas.filter((f) => f.omitida);
      default: return filas;
    }
  }, [revision, filtro]);

  if (!puedeCargarInicial(proyecto)) {
    return (
      <div className="grid gap-4">
        <h1 className="text-2xl font-bold">Carga inicial desde Excel</h1>
        <Aviso>
          {proyecto.estado !== 'activo'
            ? 'El proyecto está archivado: ya no admite movimientos.'
            : 'La carga inicial la hacen el administrador y el gerente, bodeguero o residente del proyecto.'}
        </Aviso>
      </div>
    );
  }

  if (materiales.isPending || unidades.isPending) return <Cargando />;
  if (materiales.isError) return <ErrorDeCarga error={materiales.error} reintentar={() => void materiales.refetch()} />;
  if (unidades.isError) return <ErrorDeCarga error={unidades.error} reintentar={() => void unidades.refetch()} />;

  async function bajarPlantilla() {
    setError(null);
    setDescargando(true);
    try {
      await descargarPlantilla(proyecto, materiales.data!, unidades.data!, verCostos);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setDescargando(false);
    }
  }

  async function elegirArchivo(e: ChangeEvent<HTMLInputElement>) {
    const elegido = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo después de corregirlo
    if (!elegido) return;
    setError(null);
    setRevision(null);
    setArchivo(elegido.name);
    if (!/\.xlsx$/i.test(elegido.name)) {
      setError('El archivo debe ser un libro de Excel (.xlsx). Si es .xls o .csv, ábrelo en Excel y guárdalo como .xlsx.');
      return;
    }
    setLeyendo(true);
    try {
      // Se vuelve a pedir el catálogo por si alguien agregó materiales mientras tanto.
      const [mats, unis] = await Promise.all([materiales.refetch(), unidades.refetch()]);
      if (!mats.data || !unis.data) throw mats.error ?? unis.error ?? new Error('No se pudo leer el catálogo');
      const r = await revisarArchivo(elegido, mats.data, unis.data, verCostos);
      setRevision(r);
      setNotas(`Archivo: ${elegido.name}`);
      const hayErrores = r.filas.some((f) => !f.omitida && f.errores.length > 0);
      setFiltro(hayErrores ? 'errores' : 'todas');
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setLeyendo(false);
    }
  }

  async function confirmar() {
    if (!revision) return;
    const lote = armarLote(revision);
    const texto =
      `Se van a sumar ${lote.lineas.length} ${lote.lineas.length === 1 ? 'material' : 'materiales'} a las existencias de ${proyecto.codigo}` +
      (lote.nuevos.length === 1 ? ' y se agregará 1 material nuevo al catálogo' : lote.nuevos.length > 1 ? ` y se agregarán ${lote.nuevos.length} materiales nuevos al catálogo` : '') +
      '.\n\nLos movimientos no se borran: si algo sale mal, se corrige con un ajuste o revirtiendo la carga. ¿Continuar?';
    if (!window.confirm(texto)) return;
    setError(null);
    setGuardando(true);
    const { data, error: err } = await supabase.rpc('cargar_inventario_inicial', {
      p_proyecto: proyecto.id,
      p_nuevos: lote.nuevos,
      p_lineas: lote.lineas,
      p_notas: notas.trim() || undefined,
    }).setHeader(CABECERA_CLAVE_ENVIO, envio.clave);
    if (err) {
      setGuardando(false);
      setError(mensajeDeError(err));
      return;
    }
    await Promise.all([refrescarCatalogo(qc), qc.invalidateQueries({ queryKey: ['movimientos', proyecto.id] })]);
    navigate(`${raiz}/movimientos/${data}`, { state: { recien: true } });
  }

  const listo = revision && revision.generales.length === 0 && cuentas.errores === 0 && cuentas.cargar > 0;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <Link to={`${raiz}/inventario`} className="text-sm text-tenue hover:text-tinta">← Inventario</Link>
        <h1 className="text-2xl font-bold">Carga inicial desde Excel</h1>
        <p className="text-sm text-tenue">
          Sube de una vez lo que ya hay en la bodega de {proyecto.codigo}. Antes de guardar ves cada fila y sus errores; no se guarda nada hasta que confirmes.
        </p>
      </div>

      {anteriores.data && anteriores.data.length > 0 && (
        <Aviso tipo="alerta">
          Este proyecto ya tiene {anteriores.data.length === 1 ? 'una carga inicial' : `${anteriores.data.length} cargas iniciales`} (la última del {fmtFecha(anteriores.data[0]!.fecha)}).
          Lo que subas se <b>suma</b> a lo que ya hay: no subas el mismo archivo dos veces.{' '}
          <Link to={`${raiz}/movimientos/${anteriores.data[0]!.id}`} className="underline">Ver la última</Link>
        </Aviso>
      )}

      <section className="tarjeta grid gap-3 p-4">
        <h2 className="font-semibold">1. Descarga la plantilla</h2>
        <p className="text-sm text-tenue">
          Trae los {materiales.data.filter((m) => m.activo).length} materiales del catálogo. Escribe la cantidad de los que hay; los que dejes vacíos no se cargan.
          Si un material no está en la lista, agrégalo en una fila nueva con código, descripción, categoría y unidad base.
          {verCostos ? ' El costo unitario es opcional.' : ' Sin el permiso «ver costos» la carga se guarda sin costo y Compras lo completa después.'}
        </p>
        <div>
          <button type="button" className="boton" disabled={descargando} onClick={() => void bajarPlantilla()}>
            {descargando ? 'Preparando…' : 'Descargar plantilla (.xlsx)'}
          </button>
        </div>
      </section>

      <section className="tarjeta grid gap-3 p-4">
        <h2 className="font-semibold">2. Sube el archivo lleno</h2>
        <p className="text-sm text-tenue">También sirve tu propio Excel si tiene las columnas «Código» y «Cantidad» (y para materiales nuevos, «Descripción» y «Unidad base»). Máximo {MAX_FILAS} materiales por carga.</p>
        <div className="flex flex-wrap items-center gap-3">
          <input ref={entrada} id="archivo-carga" type="file" className="sr-only" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => void elegirArchivo(e)} />
          <button type="button" className="boton-principal" disabled={leyendo || guardando} onClick={() => entrada.current?.click()}>
            {leyendo ? 'Leyendo…' : revision ? 'Subir otro archivo' : 'Elegir archivo'}
          </button>
          {archivo && <span className="min-w-0 truncate text-sm text-tenue">{archivo}</span>}
        </div>
      </section>

      {error && <Aviso tipo="error">{error}</Aviso>}

      {revision && (
        <section className="grid gap-3" aria-label="Vista previa">
          <h2 className="font-semibold">3. Revisa y confirma</h2>
          {revision.generales.map((g) => <Aviso key={g} tipo="error">{g}</Aviso>)}
          {revision.costosIgnorados && <Aviso>El archivo trae costos, pero no tienes «ver costos» en este proyecto: la carga se guarda sin costo y Compras lo completa después.</Aviso>}

          <p className="text-sm">
            Hoja «{revision.hoja}»: <b>{cuentas.todas}</b> filas · <b className="text-ok">{cuentas.cargar}</b> para cargar
            {cuentas.nuevos > 0 && <> ({cuentas.nuevos} {cuentas.nuevos === 1 ? 'material nuevo' : 'materiales nuevos'})</>}
            {' · '}{cuentas.omitidas} sin cantidad
            {cuentas.errores > 0 && <> · <b className="text-error">{cuentas.errores} con error</b></>}
          </p>

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar filas">
            {([
              ['errores', 'Con error'],
              ['cargar', 'Para cargar'],
              ['nuevos', 'Nuevos'],
              ['omitidas', 'Sin cantidad'],
              ['todas', 'Todas'],
            ] as [Filtro, string][]).filter(([f]) => f === 'todas' || cuentas[f] > 0).map(([f, nombre]) => (
              <button key={f} type="button" className={`chip shrink-0 ${filtro === f ? 'chip-activo' : ''}`} onClick={() => setFiltro(f)}>
                {nombre} ({cuentas[f]})
              </button>
            ))}
          </div>

          {visibles.length === 0 ? <Vacio titulo="No hay filas en este filtro" /> : <TablaFilas filas={visibles} verCostos={verCostos} />}

          {cuentas.errores > 0 ? (
            <Aviso tipo="error">Corrige {cuentas.errores === 1 ? 'la fila con error' : `las ${cuentas.errores} filas con error`} en el Excel y vuelve a subirlo. No se guarda nada mientras haya errores.</Aviso>
          ) : listo ? (
            <div className="tarjeta grid gap-3 p-4">
              <label className="grid gap-1">
                <span className="etiqueta">Nota (opcional)</span>
                <input id="carga-notas" className="campo" value={notas} maxLength={300} onChange={(e) => setNotas(e.target.value)} />
              </label>
              {!enLinea && <Aviso tipo="alerta">Sin conexión: espera a tener señal para guardar.</Aviso>}
              <div>
                <button type="button" className="boton-principal" disabled={guardando || !enLinea} onClick={() => void confirmar()}>
                  {guardando ? 'Guardando…' : `Cargar ${cuentas.cargar} ${cuentas.cargar === 1 ? 'material' : 'materiales'} al inventario`}
                </button>
              </div>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}

function Estado({ f }: { f: FilaRevisada }) {
  if (f.omitida) return <Pill>Sin cantidad</Pill>;
  if (f.errores.length) return <Pill tipo="error">Error</Pill>;
  if (!f.material) return <Pill tipo="alerta">Nuevo</Pill>;
  return <Pill tipo="ok">Lista</Pill>;
}

function cantidadTexto(f: FilaRevisada) {
  if (f.cantidad == null) return '—';
  const escrita = fmtCantidad(f.cantidad, f.unidad || '');
  return f.factor !== 1 && f.unidadBase ? `${escrita} = ${fmtCantidad(f.cantidad * f.factor, f.unidadBase)}` : escrita;
}

/** Las primeras 300 filas del filtro (para no trabar el celular con archivos grandes). */
function TablaFilas({ filas, verCostos }: { filas: FilaRevisada[]; verCostos: boolean }) {
  const mostradas = filas.slice(0, 300);
  return (
    <>
      {/* Celular: lista */}
      <ul className="tarjeta divide-y divide-linea md:hidden">
        {mostradas.map((f) => (
          <li key={f.fila} className="grid gap-1 px-3 py-2.5">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-semibold">{f.descripcion || f.codigo || '(sin código)'}</span>
              <Estado f={f} />
            </span>
            <span className="text-sm text-tenue">Fila {f.fila} · {f.codigo || 'sin código'} · {cantidadTexto(f)}{verCostos && f.costo != null && ` · ${fmtCostoUnitario(f.costo)}`}</span>
            {f.errores.map((e) => <span key={e} className="text-sm text-error">{e}</span>)}
          </li>
        ))}
      </ul>
      {/* PC: tabla */}
      <div className="tarjeta hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-tenue">
            <tr className="border-b border-linea">
              <th className="px-3 py-2 font-medium">Fila</th>
              <th className="px-3 py-2 font-medium">Código</th>
              <th className="px-3 py-2 font-medium">Material</th>
              <th className="px-3 py-2 text-right font-medium">Cantidad</th>
              {verCostos && <th className="px-3 py-2 text-right font-medium">Costo unitario <Llave /></th>}
              <th className="px-3 py-2 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {mostradas.map((f) => (
              <tr key={f.fila} className={f.errores.length && !f.omitida ? 'bg-error-fondo/40' : undefined}>
                <td className="num px-3 py-2 text-tenue">{f.fila}</td>
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{f.codigo || '—'}</td>
                <td className="px-3 py-2">
                  <span className="block">{f.descripcion || '—'}</span>
                  {!f.material && f.codigo && !f.omitida && <span className="block text-xs text-tenue">Nuevo · {f.categoria || 'General'} · en {f.unidadBase || '?'}</span>}
                  {f.errores.map((e) => <span key={e} className="block text-xs text-error">{e}</span>)}
                </td>
                <td className="num whitespace-nowrap px-3 py-2 text-right">{cantidadTexto(f)}</td>
                {verCostos && <td className="num whitespace-nowrap px-3 py-2 text-right text-tenue">{f.costo != null ? fmtCostoUnitario(f.costo) : '—'}</td>}
                <td className="px-3 py-2"><Estado f={f} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filas.length > mostradas.length && <p className="text-sm text-tenue">Se muestran las primeras {mostradas.length} de {filas.length} filas de este filtro.</p>}
    </>
  );
}
