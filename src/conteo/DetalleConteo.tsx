import { useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtCantidad, fmtFechaHora } from '../lib/formato';
import { mensajeDeError } from '../lib/errores';
import { useEnLinea } from '../lib/useEnLinea';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useMateriales, type MaterialCatalogo } from '../lib/catalogo';
import { leerNumero } from '../registrar/LineasMaterial';
import { SelectorMaterial } from '../registrar/SelectorMaterial';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { Progreso } from './Conteos';
import { PillEstadoConteo, alcanceConteo, numeroConteo, puedeAplicarConteo, puedeContar } from './api';

const SELECT = `id, numero, estado, categorias, notas, motivo, movimiento_id, motivo_cancelacion,
  iniciado_en, aplicado_en, cancelado_en,
  iniciador:perfiles!conteos_iniciado_por_fkey(nombre),
  aplicador:perfiles!conteos_aplicado_por_fkey(nombre),
  cancelador:perfiles!conteos_cancelado_por_fkey(nombre),
  lineas:conteo_lineas(id, material_id, contado, esperado_al_contar, diferencia, contado_en, agregado, nota,
    contador:perfiles!conteo_lineas_contado_por_fkey(nombre),
    material:materiales(codigo, descripcion, categoria, unidad_base))`;

type Pestana = 'contar' | 'diferencias';
type Filtro = 'sin_contar' | 'contados' | 'todos';

export function DetalleConteo() {
  const proyecto = useProyecto();
  const { conteoId } = useParams();
  const queryClient = useQueryClient();
  const clave = ['conteos', proyecto.id, 'detalle', conteoId];
  useCambiosEnVivo(proyecto.id, ['conteos', 'conteo_lineas'], [clave]);
  const materiales = useMateriales();

  const consulta = useQuery({
    queryKey: clave,
    queryFn: async () => {
      const { data, error } = await supabase.from('conteos').select(SELECT).eq('id', conteoId!).eq('proyecto_id', proyecto.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const contador = puedeContar(proyecto);
  const [pestana, setPestana] = useState<Pestana>(contador ? 'contar' : 'diferencias');
  const [filtro, setFiltro] = useState<Filtro>('sin_contar');
  const [buscar, setBuscar] = useState('');

  const unidades = useMemo(() => new Map((materiales.data ?? []).map((m) => [m.id, m])), [materiales.data]);

  if (consulta.isPending) return <Cargando />;
  if (consulta.isError) return <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />;
  const c = consulta.data;
  if (!c) {
    return (
      <Vacio titulo="No se encontró el conteo">
        <Link to={`/p/${proyecto.id}/conteo`} className="font-medium underline">Volver a Conteo físico</Link>
      </Vacio>
    );
  }

  const enCurso = c.estado === 'en_curso';
  const lineas = [...c.lineas].sort((a, b) =>
    (a.material?.categoria ?? '').localeCompare(b.material?.categoria ?? '') || (a.material?.descripcion ?? '').localeCompare(b.material?.descripcion ?? ''));
  const contados = lineas.filter((l) => l.contado != null);
  const refrescar = () => queryClient.invalidateQueries({ queryKey: ['conteos', proyecto.id] });

  const texto = buscar.trim().toLowerCase();
  const visibles = lineas
    .filter((l) => filtro === 'todos' || (filtro === 'contados') === (l.contado != null))
    .filter((l) => !texto || texto.split(/\s+/).every((p) => `${l.material?.codigo} ${l.material?.descripcion} ${l.material?.categoria}`.toLowerCase().includes(p)));

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="grid gap-1">
        <Link to={`/p/${proyecto.id}/conteo`} className="text-sm text-tenue hover:text-tinta">← Conteo físico</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">Conteo {numeroConteo(c.numero)}</h1>
          <PillEstadoConteo estado={c.estado} />
        </div>
        <p className="text-sm text-tenue">
          {alcanceConteo(c.categorias)} · iniciado el {fmtFechaHora(c.iniciado_en)}{c.iniciador?.nombre ? ` por ${c.iniciador.nombre}` : ''}
          {c.notas ? ` · ${c.notas}` : ''}
        </p>
      </div>

      {c.estado === 'aplicado' && (
        <Aviso tipo="ok">
          Aplicado el {fmtFechaHora(c.aplicado_en)}{c.aplicador?.nombre ? ` por ${c.aplicador.nombre}` : ''}: «{c.motivo?.replace(/\.$/, '')}».{' '}
          {c.movimiento_id
            ? <Link to={`/p/${proyecto.id}/movimientos/${c.movimiento_id}`} className="font-semibold underline">Ver el ajuste</Link>
            : 'No hubo diferencias: el inventario no cambió.'}
        </Aviso>
      )}
      {c.estado === 'cancelado' && (
        <Aviso>Cancelado el {fmtFechaHora(c.cancelado_en)}{c.cancelador?.nombre ? ` por ${c.cancelador.nombre}` : ''}: «{c.motivo_cancelacion?.replace(/\.$/, '')}». El inventario no cambió.</Aviso>
      )}

      {enCurso && <Progreso contados={contados.length} total={lineas.length} />}

      {enCurso && (
        <div className="fila-chips" role="tablist" aria-label="Paso del conteo">
          {([['contar', 'Contar'], ['diferencias', 'Diferencias']] as const).map(([valor, nombre]) => (
            <button key={valor} type="button" role="tab" aria-selected={pestana === valor} className={`chip ${pestana === valor ? 'chip-activo' : ''}`}
              onClick={() => setPestana(valor)}>
              {nombre}
            </button>
          ))}
        </div>
      )}

      {enCurso && pestana === 'contar' ? (
        <section className="grid gap-3">
          <p className="text-sm text-tenue">
            Cuenta lo que ves en la bodega y anótalo. La app no muestra cuánto debería haber, para que el conteo sea limpio.
            Puedes contar en otra unidad (rollo, caja…): se guarda en la unidad base.
          </p>
          {/* Fijo al bajar: se cuenta un material tras otro sin volver arriba. */}
          <div className="sticky top-(--alto-encabezado,0px) z-10 -mx-4 grid gap-2 border-b border-linea/60 bg-fondo/95 px-4 py-2 backdrop-blur md:top-(--alto-franjas,0px)">
            <input className="campo" type="search" placeholder="Buscar material por nombre o código…" value={buscar}
              aria-label="Buscar material" onChange={(e) => setBuscar(e.target.value)} />
            <div className="fila-chips" role="group" aria-label="Filtro">
              {([['sin_contar', `Sin contar (${lineas.length - contados.length})`], ['contados', `Contados (${contados.length})`], ['todos', 'Todos']] as const).map(([valor, nombre]) => (
                <button key={valor} type="button" aria-pressed={filtro === valor} className={`chip ${filtro === valor ? 'chip-activo' : ''}`} onClick={() => setFiltro(valor)}>
                  {nombre}
                </button>
              ))}
            </div>
          </div>
          {visibles.length === 0 ? (
            <Vacio titulo={filtro === 'sin_contar' && !texto ? 'Ya contaste todo' : 'Nada con este filtro'}>
              {filtro === 'sin_contar' && !texto ? 'Revisa las diferencias para terminar el conteo.' : 'Prueba con otro filtro o búsqueda.'}
            </Vacio>
          ) : (
            <ul className="tarjeta divide-y divide-linea">
              {visibles.map((l) => (
                <FilaConteo key={l.id} linea={l} material={unidades.get(l.material_id)} editable={contador} alGuardar={refrescar} />
              ))}
            </ul>
          )}
          {contador && materiales.data && (
            <AgregarMaterial conteoId={c.id} materiales={materiales.data} enLista={new Set(lineas.map((l) => l.material_id))}
              alAgregar={async (m) => { setBuscar(m.codigo); setFiltro('todos'); await refrescar(); }} />
          )}
        </section>
      ) : (
        <Diferencias conteo={c} lineas={lineas} alCambiar={refrescar} />
      )}
    </div>
  );
}

type Linea = {
  id: string;
  material_id: string;
  contado: number | null;
  esperado_al_contar: number | null;
  diferencia: number | null;
  contado_en: string | null;
  agregado: boolean;
  nota: string | null;
  contador: { nombre: string } | null;
  material: { codigo: string; descripcion: string; categoria: string; unidad_base: string } | null;
};

function FilaConteo({ linea: l, material, editable, alGuardar }: {
  linea: Linea; material: MaterialCatalogo | undefined; editable: boolean; alGuardar: () => Promise<void>;
}) {
  const enLinea = useEnLinea();
  const base = l.material?.unidad_base ?? '';
  const opciones = material?.unidades ?? [{ unidad: base, factor: 1 }];
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState('');
  const [unidad, setUnidad] = useState(base);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const contado = l.contado == null ? null : Number(l.contado);
  const abierto = editable && (contado == null || editando);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const n = leerNumero(texto);
    if (n == null || n < 0) { setError('Escribe la cantidad contada (0 si no hay).'); return; }
    setGuardando(true);
    const { error: err } = await supabase.rpc('contar_material', {
      p_linea: l.id, p_cantidad: n, p_unidad: unidad === base ? undefined : unidad,
    });
    setGuardando(false);
    if (err) { setError(mensajeDeError(err)); return; }
    setEditando(false);
    setTexto('');
    await alGuardar();
  }

  return (
    <li className="grid gap-2 px-3 py-2.5">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <b className="block leading-tight">{l.material?.descripcion}</b>
          <span className="font-mono text-xs text-tenue">{l.material?.codigo} · {l.material?.categoria}{l.agregado ? ' · agregado al contar' : ''}</span>
        </span>
        {contado != null && !editando && (
          <span className="shrink-0 text-right">
            <b className="num block font-mono">✓ {fmtCantidad(contado, base)}</b>
            {editable && <button type="button" className="text-sm text-tenue underline" onClick={() => { setEditando(true); setTexto(String(contado)); setUnidad(base); }}>Cambiar</button>}
          </span>
        )}
      </div>
      {contado != null && !editando && l.contador?.nombre && (
        <span className="text-xs text-tenue">Contó {l.contador.nombre} · {fmtFechaHora(l.contado_en)}</span>
      )}
      {abierto && (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => void guardar(e)} noValidate>
          {/* En el celular cantidad, unidad y Guardar caben en una línea. */}
          <input className={`campo w-0 min-w-16 flex-1 text-right sm:w-28 sm:flex-none ${error ? 'border-error' : ''}`} inputMode="decimal" placeholder="Cantidad" value={texto}
            aria-label={`Cantidad contada de ${l.material?.descripcion}`} disabled={guardando} onChange={(e) => setTexto(e.target.value)} />
          {opciones.length > 1 ? (
            <select className="campo w-auto max-w-28 shrink-0" value={unidad} aria-label="Unidad" disabled={guardando} onChange={(e) => setUnidad(e.target.value)}>
              {opciones.map((o) => <option key={o.unidad} value={o.unidad}>{o.factor === 1 ? o.unidad : `${o.unidad} (${o.factor} ${base})`}</option>)}
            </select>
          ) : <span className="text-sm">{base}</span>}
          <button type="submit" className="boton-principal" disabled={guardando || !enLinea}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          {editando && <button type="button" className="boton" disabled={guardando} onClick={() => { setEditando(false); setError(null); }}>Volver</button>}
          {error && <span className="w-full text-sm text-error" role="alert">{error}</span>}
        </form>
      )}
    </li>
  );
}

function AgregarMaterial({ conteoId, materiales, enLista, alAgregar }: {
  conteoId: string; materiales: MaterialCatalogo[]; enLista: Set<string>; alAgregar: (m: MaterialCatalogo) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="tarjeta grid gap-2 p-3">
      <SelectorMaterial materiales={materiales} excluir={enLista} etiqueta="¿Encontraste un material que no está en la lista? Agrégalo"
        alElegir={async (m) => {
          setError(null);
          const { error: err } = await supabase.rpc('agregar_a_conteo', { p_conteo: conteoId, p_material: m.id });
          if (err) { setError(mensajeDeError(err)); return; }
          await alAgregar(m);
        }} />
      {error && <Aviso tipo="error">{error}</Aviso>}
    </div>
  );
}

function Diferencias({ conteo: c, lineas, alCambiar }: {
  conteo: { id: string; estado: string; movimiento_id: string | null };
  lineas: Linea[];
  alCambiar: () => Promise<void>;
}) {
  const proyecto = useProyecto();
  const enLinea = useEnLinea();
  const enCurso = c.estado === 'en_curso';
  const [motivo, setMotivo] = useState('');
  const [cancelando, setCancelando] = useState(false);
  const [motivoCancelar, setMotivoCancelar] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);

  const contados = lineas.filter((l) => l.contado != null);
  const conDiferencia = contados.filter((l) => Number(l.diferencia) !== 0)
    .sort((a, b) => Math.abs(Number(b.diferencia)) - Math.abs(Number(a.diferencia)));
  const sinContar = lineas.length - contados.length;
  const aplicar = enCurso && puedeAplicarConteo(proyecto);
  const cancelar = enCurso && (puedeContar(proyecto) || puedeAplicarConteo(proyecto));

  async function aplicarConteo(e: FormEvent) {
    e.preventDefault();
    setIntento(true);
    setError(null);
    if (!motivo.trim()) return;
    const resumen = conDiferencia.length === 0
      ? 'No hay diferencias: el conteo se cierra sin cambiar el inventario. ¿Continuar?'
      : `Se registrará un ajuste de ${conDiferencia.length} ${conDiferencia.length === 1 ? 'material' : 'materiales'}${sinContar > 0 ? ` (${sinContar} sin contar no se tocan)` : ''}. ¿Continuar?`;
    if (!window.confirm(resumen)) return;
    setGuardando(true);
    const { error: err } = await supabase.rpc('aplicar_conteo', { p_conteo: c.id, p_motivo: motivo.trim() });
    setGuardando(false);
    if (err) { setError(mensajeDeError(err)); return; }
    setIntento(false);
    await alCambiar();
  }

  async function cancelarConteo(e: FormEvent) {
    e.preventDefault();
    setIntento(true);
    setError(null);
    if (!motivoCancelar.trim()) return;
    setGuardando(true);
    const { error: err } = await supabase.rpc('cancelar_conteo', { p_conteo: c.id, p_motivo: motivoCancelar.trim() });
    setGuardando(false);
    if (err) { setError(mensajeDeError(err)); return; }
    setCancelando(false);
    setIntento(false);
    await alCambiar();
  }

  return (
    <section className="grid gap-4">
      <p className="text-sm text-tenue">
        {contados.length} {contados.length === 1 ? 'contado' : 'contados'}: {conDiferencia.length} con diferencia y {contados.length - conDiferencia.length} sin diferencia.
        {sinContar > 0 && ` ${sinContar} sin contar${enCurso ? ': no se ajustan.' : '.'}`}
        {enCurso && ' La diferencia se mide contra lo que decía la app cuando se anotó cada material.'}
      </p>

      {conDiferencia.length > 0 ? (
        <div className="tarjeta overflow-x-auto" tabIndex={0} role="region" aria-label="Diferencias del conteo">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-linea text-tenue">
              <tr>
                <th scope="col" className="p-2">Material</th>
                <th scope="col" className="p-2 text-right">En la app</th>
                <th scope="col" className="p-2 text-right">Contado</th>
                <th scope="col" className="p-2 text-right">Diferencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              {conDiferencia.map((l) => {
                const u = l.material?.unidad_base ?? '';
                const d = Number(l.diferencia);
                return (
                  <tr key={l.id} className="align-top">
                    <th scope="row" className="min-w-40 p-2 font-medium">
                      {l.material?.descripcion}
                      <span className="block font-mono text-xs font-normal text-tenue">{l.material?.codigo}{l.contador?.nombre ? ` · contó ${l.contador.nombre}` : ''}</span>
                    </th>
                    <td className="num whitespace-nowrap p-2 text-right">{fmtCantidad(Number(l.esperado_al_contar), u)}</td>
                    <td className="num whitespace-nowrap p-2 text-right">{fmtCantidad(Number(l.contado), u)}</td>
                    <td className={`num whitespace-nowrap p-2 text-right font-semibold ${d < 0 ? 'text-error' : 'text-ok'}`}>
                      {d > 0 ? '+' : '−'}{fmtCantidad(Math.abs(d), u)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : contados.length > 0 ? (
        <Aviso tipo="ok">Todo lo contado coincide con la app.</Aviso>
      ) : (
        <Vacio titulo="Todavía no hay nada contado">Las diferencias aparecen aquí a medida que se cuenta.</Vacio>
      )}

      {aplicar && contados.length > 0 && !cancelando && (
        <form className="tarjeta grid gap-3 p-4" onSubmit={(e) => void aplicarConteo(e)} noValidate>
          <h2 className="font-semibold">Aplicar el conteo</h2>
          <p className="text-sm text-tenue">
            {conDiferencia.length === 0
              ? 'No hay diferencias: se cierra el conteo y el inventario queda igual.'
              : 'Se registra un solo ajuste con estas diferencias. Lo que falta resta del inventario y lo que sobra suma al costo promedio.'}
          </p>
          <label className="grid gap-1">
            <span className="etiqueta">Motivo</span>
            <textarea className={`campo min-h-16 ${intento && !motivo.trim() ? 'border-error' : ''}`} placeholder="Ej.: conteo de fin de mes; mermas por cortes de cable."
              value={motivo} disabled={guardando} onChange={(e) => setMotivo(e.target.value)} />
          </label>
          {intento && !motivo.trim() && <Aviso tipo="error">Escribe el motivo del ajuste.</Aviso>}
          {error && <Aviso tipo="error">{error}</Aviso>}
          {!enLinea && <Aviso tipo="error">Sin conexión. Cuando vuelva el internet podrás aplicar el conteo.</Aviso>}
          <button type="submit" className="boton-principal py-3 sm:justify-self-start" disabled={guardando || !enLinea}>
            {guardando ? 'Aplicando…' : conDiferencia.length === 0 ? 'Cerrar sin diferencias' : `Aplicar ajuste (${conDiferencia.length})`}
          </button>
        </form>
      )}
      {enCurso && !aplicar && contados.length > 0 && (
        <Aviso>Lo aplica quien tiene el permiso de hacer ajustes en esta obra (por ejemplo, el supervisor general o el residente).</Aviso>
      )}

      {cancelar && (
        cancelando ? (
          <form className="tarjeta grid gap-3 p-4" onSubmit={(e) => void cancelarConteo(e)} noValidate>
            <h2 className="font-semibold">Cancelar el conteo</h2>
            <p className="text-sm text-tenue">Se descarta lo contado y el inventario queda igual.</p>
            <label className="grid gap-1">
              <span className="etiqueta">Por qué se cancela</span>
              <textarea className={`campo min-h-16 ${intento && !motivoCancelar.trim() ? 'border-error' : ''}`} value={motivoCancelar} disabled={guardando}
                autoFocus onChange={(e) => setMotivoCancelar(e.target.value)} />
            </label>
            {error && <Aviso tipo="error">{error}</Aviso>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="boton border-error text-error" disabled={guardando || !enLinea}>{guardando ? 'Cancelando…' : 'Cancelar conteo'}</button>
              <button type="button" className="boton" disabled={guardando} onClick={() => { setCancelando(false); setError(null); setIntento(false); }}>Volver</button>
            </div>
          </form>
        ) : (
          <button type="button" className="boton justify-self-start" onClick={() => { setCancelando(true); setError(null); setIntento(false); }}>Cancelar conteo…</button>
        )
      )}
    </section>
  );
}
