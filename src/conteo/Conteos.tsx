import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fmtFecha, fmtFechaHora } from '../lib/formato';
import { mensajeDeError } from '../lib/errores';
import { useEnLinea } from '../lib/useEnLinea';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { PillEstadoConteo, alcanceConteo, numeroConteo, puedeAplicarConteo, puedeContar } from './api';

export function Conteos() {
  const proyecto = useProyecto();
  const clave = ['conteos', proyecto.id];
  useCambiosEnVivo(proyecto.id, ['conteos', 'conteo_lineas'], [clave]);

  const consulta = useQuery({
    queryKey: [...clave, 'lista'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('conteos')
        .select('id, numero, estado, categorias, notas, iniciado_en, aplicado_en, cancelado_en, iniciador:perfiles!conteos_iniciado_por_fkey(nombre), lineas:conteo_lineas(contado, diferencia)')
        .eq('proyecto_id', proyecto.id)
        .order('iniciado_en', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });

  const enCurso = consulta.data?.find((c) => c.estado === 'en_curso');
  const historial = (consulta.data ?? []).filter((c) => c.estado !== 'en_curso');

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div>
        <h1 className="text-2xl font-bold">Conteo físico</h1>
        <p className="text-sm text-tenue">
          Cuenta lo que hay en la bodega sin ver lo que dice la app. Al final se revisan las diferencias y se corrigen con un solo ajuste.
        </p>
      </div>

      {consulta.isPending ? <Cargando /> : consulta.isError ? (
        <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />
      ) : (
        <>
          {enCurso ? (
            <Link to={enCurso.id} className="tarjeta grid gap-2 p-4 hover:bg-suave">
              <span className="flex flex-wrap items-center gap-2">
                <b>Conteo {numeroConteo(enCurso.numero)}</b>
                <PillEstadoConteo estado={enCurso.estado} />
              </span>
              <Progreso contados={enCurso.lineas.filter((l) => l.contado != null).length} total={enCurso.lineas.length} />
              <span className="text-sm text-tenue">
                {alcanceConteo(enCurso.categorias)} · iniciado el {fmtFechaHora(enCurso.iniciado_en)}{enCurso.iniciador?.nombre ? ` por ${enCurso.iniciador.nombre}` : ''}
              </span>
              <span className="font-semibold underline">{puedeContar(proyecto) ? 'Seguir contando →' : puedeAplicarConteo(proyecto) ? 'Revisar diferencias →' : 'Ver avance →'}</span>
            </Link>
          ) : puedeContar(proyecto) ? (
            <IniciarConteo />
          ) : (
            <Aviso>No hay un conteo en curso. Lo inicia el bodeguero o el residente de la obra.</Aviso>
          )}

          <section className="grid gap-2">
            <h2 className="font-semibold">Conteos anteriores</h2>
            {historial.length === 0 ? (
              <Vacio titulo="Todavía no hay conteos terminados">Aquí quedan los conteos aplicados o cancelados, con sus diferencias.</Vacio>
            ) : (
              <ul className="tarjeta divide-y divide-linea">
                {historial.map((c) => {
                  const contados = c.lineas.filter((l) => l.contado != null).length;
                  const dif = c.lineas.filter((l) => l.diferencia != null && Number(l.diferencia) !== 0).length;
                  return (
                    <li key={c.id}>
                      <Link to={c.id} className="grid gap-0.5 px-3 py-2.5 hover:bg-suave active:bg-suave">
                        <span className="flex items-center justify-between gap-2">
                          <b className="font-mono">{numeroConteo(c.numero)}</b>
                          <PillEstadoConteo estado={c.estado} />
                        </span>
                        <span className="text-sm text-tenue">
                          {fmtFecha(c.aplicado_en ?? c.cancelado_en ?? c.iniciado_en)} · {alcanceConteo(c.categorias)} · {contados} {contados === 1 ? 'contado' : 'contados'}
                          {c.estado === 'aplicado' && <> · {dif === 0 ? 'sin diferencias' : `${dif} con diferencia`}</>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export function Progreso({ contados, total }: { contados: number; total: number }) {
  const pct = total === 0 ? 0 : Math.round((contados / total) * 100);
  return (
    <div className="grid gap-1">
      <div className="h-2 overflow-hidden rounded-full bg-suave" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={contados}
        aria-label="Materiales contados">
        <div className="h-full rounded-full bg-acento" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-sm"><b>{contados}</b> de {total} {total === 1 ? 'material contado' : 'materiales contados'}</span>
    </div>
  );
}

function IniciarConteo() {
  const proyecto = useProyecto();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const enLinea = useEnLinea();
  const [todo, setTodo] = useState(true);
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categorias = useQuery({
    queryKey: ['conteos', proyecto.id, 'categorias'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('categorias_para_conteo', { p_proyecto: proyecto.id });
      if (error) throw error;
      return data;
    },
  });

  const total = (categorias.data ?? []).reduce((s, c) => s + (todo || elegidas.has(c.categoria) ? c.materiales : 0), 0);

  async function iniciar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!todo && elegidas.size === 0) { setError('Elige al menos una categoría o cuenta toda la bodega.'); return; }
    setGuardando(true);
    const { data, error: err } = await supabase.rpc('iniciar_conteo', {
      p_proyecto: proyecto.id,
      p_categorias: todo ? undefined : [...elegidas],
      p_notas: notas.trim() || undefined,
    });
    setGuardando(false);
    if (err) { setError(mensajeDeError(err)); return; }
    await queryClient.invalidateQueries({ queryKey: ['conteos', proyecto.id] });
    navigate(`/p/${proyecto.id}/conteo/${data}`);
  }

  return (
    <form className="tarjeta grid gap-4 p-4" onSubmit={(e) => void iniciar(e)} noValidate>
      <h2 className="font-semibold">Iniciar un conteo</h2>
      <fieldset className="grid gap-2">
        <legend className="etiqueta mb-1">Qué vas a contar</legend>
        <div className="fila-chips" role="radiogroup" aria-label="Qué vas a contar">
          <button type="button" role="radio" aria-checked={todo} className={`chip ${todo ? 'chip-activo' : ''}`} onClick={() => setTodo(true)}>Toda la bodega</button>
          <button type="button" role="radio" aria-checked={!todo} className={`chip ${!todo ? 'chip-activo' : ''}`} onClick={() => setTodo(false)}>Algunas categorías</button>
        </div>
        {!todo && (
          categorias.isPending ? <Cargando /> : categorias.isError ? (
            <ErrorDeCarga error={categorias.error} reintentar={() => void categorias.refetch()} />
          ) : categorias.data.length === 0 ? (
            <p className="text-sm text-tenue">Esta bodega todavía no tiene materiales.</p>
          ) : (
            <div className="grid gap-1 sm:grid-cols-2">
              {categorias.data.map((c) => (
                <label key={c.categoria} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-suave">
                  <input type="checkbox" className="size-4" checked={elegidas.has(c.categoria)}
                    onChange={(e) => setElegidas((s) => { const n = new Set(s); if (e.target.checked) n.add(c.categoria); else n.delete(c.categoria); return n; })} />
                  <span>{c.categoria} <span className="text-sm text-tenue">({c.materiales})</span></span>
                </label>
              ))}
            </div>
          )
        )}
        <p className="text-sm text-tenue">
          La lista trae los materiales que han pasado por esta bodega{categorias.data ? ` (${total})` : ''}, también los que hoy están en cero. Si encuentras otro, lo agregas al contar.
        </p>
      </fieldset>
      <label className="grid gap-1">
        <span className="etiqueta">Notas (opcional)</span>
        <input className="campo" placeholder="Ej.: conteo de fin de mes" value={notas} onChange={(e) => setNotas(e.target.value)} disabled={guardando} />
      </label>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!enLinea && <Aviso tipo="error">Sin conexión. Cuando vuelva el internet podrás iniciar el conteo.</Aviso>}
      <button type="submit" className="boton-principal py-3 sm:justify-self-start" disabled={guardando || !enLinea}>
        {guardando ? 'Iniciando…' : 'Iniciar conteo'}
      </button>
    </form>
  );
}
