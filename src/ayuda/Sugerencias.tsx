import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase, type Enums } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtFechaHora } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { useSesion } from '../auth/sesion';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { contactosDe } from '../lib/contactos';

type Tipo = Enums['tipo_sugerencia'];

const TIPOS: { valor: Tipo; nombre: string; ayuda: string }[] = [
  { valor: 'pregunta', nombre: 'Pregunta', ayuda: '¿Cómo se hace algo? ¿Por qué pasa algo?' },
  { valor: 'sugerencia', nombre: 'Sugerencia', ayuda: 'Una idea para que la app te sirva mejor' },
  { valor: 'problema', nombre: 'Problema', ayuda: 'Algo que no funciona o da error' },
];
const nombreTipo = (t: Tipo) => TIPOS.find((x) => x.valor === t)?.nombre ?? t;
const MAXIMO = 2000;

const SELECT = 'id, tipo, mensaje, respuesta, respondida_en, creado_en, usuario_id, autor:perfiles!sugerencias_usuario_id_fkey(nombre), respondio:perfiles!sugerencias_respondida_por_fkey(nombre)';

function useSugerencias(clave: string, filtro?: string) {
  return useQuery({
    queryKey: ['sugerencias', clave],
    queryFn: async () => {
      let q = supabase.from('sugerencias').select(SELECT).order('creado_en', { ascending: false }).limit(200);
      if (filtro) q = q.eq('usuario_id', filtro);
      const { data, error } = await q;
      if (error) throw error;
      const contactos = await contactosDe(data.map((s) => s.usuario_id));
      return data.map((s) => ({ ...s, autor: s.autor && { ...s.autor, correo: contactos.get(s.usuario_id)?.correo ?? '' } }));
    },
  });
}

/** Formulario para enviar una pregunta, sugerencia o problema. */
export function EnviarSugerencia() {
  const enLinea = useEnLinea();
  const queryClient = useQueryClient();
  const [tipo, setTipo] = useState<Tipo>('pregunta');
  const [mensaje, setMensaje] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const largo = mensaje.trim().length;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setResultado(null);
    const { error } = await supabase.from('sugerencias').insert({ tipo, mensaje: mensaje.trim() });
    setEnviando(false);
    if (error) {
      setResultado({ ok: false, texto: mensajeDeError(error) });
      return;
    }
    setMensaje('');
    setResultado({ ok: true, texto: 'Enviado. El administrador te responderá en «Mis mensajes».' });
    void queryClient.invalidateQueries({ queryKey: ['sugerencias'] });
  };

  return (
    <form onSubmit={(e) => void enviar(e)} className="tarjeta grid gap-4 p-4">
      <div className="grid gap-1">
        <h2 className="font-semibold">Envía una pregunta o sugerencia</h2>
        <p className="text-sm text-tenue">La lee el administrador. Escribe con tus palabras; si es un problema, cuenta en qué pantalla estabas y qué hiciste.</p>
      </div>
      <fieldset className="grid gap-2">
        <legend className="etiqueta mb-1">¿Qué quieres enviar?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {TIPOS.map((t) => (
            <label key={t.valor} className={`tarjeta flex cursor-pointer gap-2 p-3 ${tipo === t.valor ? 'border-tinta' : ''}`}>
              <input type="radio" name="tipo" value={t.valor} checked={tipo === t.valor} onChange={() => setTipo(t.valor)} className="mt-1" />
              <span className="grid gap-0.5">
                <span className="font-semibold">{t.nombre}</span>
                <span className="text-xs text-tenue">{t.ayuda}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-1">
        <span className="etiqueta">Mensaje</span>
        <textarea className="campo min-h-28" value={mensaje} maxLength={MAXIMO} onChange={(e) => setMensaje(e.target.value)} disabled={enviando}
          placeholder={tipo === 'problema' ? 'Ej.: En «Nueva salida», al agregar cable #12 sale un error…' : tipo === 'sugerencia' ? 'Ej.: Que la salida recuerde el último nivel que usé…' : 'Ej.: ¿Cómo registro material que me prestó otro proyecto?'} />
        <span className="num justify-self-end text-xs text-tenue">{largo} / {MAXIMO}</span>
      </label>
      {resultado && <Aviso tipo={resultado.ok ? 'ok' : 'error'}>{resultado.texto}</Aviso>}
      {!enLinea && <Aviso tipo="alerta">Sin conexión: podrás enviarlo cuando vuelva la señal.</Aviso>}
      <button type="submit" className="boton-principal justify-self-start" disabled={!enLinea || enviando || largo < 5}>
        {enviando ? 'Enviando…' : 'Enviar'}
      </button>
    </form>
  );
}

function PillTipo({ tipo }: { tipo: Tipo }) {
  return <Pill tipo={tipo === 'problema' ? 'error' : tipo === 'sugerencia' ? 'ok' : 'neutro'}>{nombreTipo(tipo)}</Pill>;
}

/** Los mensajes que envió la persona, con la respuesta del administrador. */
export function MisMensajes() {
  const { perfil } = useSesion();
  const mensajes = useSugerencias(`mios-${perfil?.id}`, perfil?.id);

  if (mensajes.isPending) return <Cargando />;
  if (mensajes.isError) return <ErrorDeCarga error={mensajes.error} reintentar={() => void mensajes.refetch()} />;
  if (mensajes.data.length === 0) return <Vacio titulo="Todavía no has enviado mensajes">Cuando envíes una pregunta o sugerencia, aquí verás la respuesta.</Vacio>;

  return (
    <ul className="grid gap-3">
      {mensajes.data.map((m) => (
        <li key={m.id} className="tarjeta grid gap-2 p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <PillTipo tipo={m.tipo} />
            <span className="text-tenue">{fmtFechaHora(m.creado_en)}</span>
            <span className="ml-auto">{m.respuesta ? <Pill tipo="ok">Respondida</Pill> : <Pill tipo="alerta">Sin respuesta todavía</Pill>}</span>
          </div>
          <p className="whitespace-pre-wrap">{m.mensaje}</p>
          {m.respuesta && (
            <div className="grid gap-1 rounded-md bg-suave p-3 text-sm">
              <span className="text-xs font-semibold text-tenue">Respuesta de {m.respondio?.nombre ?? 'el administrador'} · {fmtFechaHora(m.respondida_en)}</span>
              <p className="whitespace-pre-wrap">{m.respuesta}</p>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

type FiltroBandeja = 'sin-responder' | 'respondidas' | 'todas';

/** Bandeja del administrador: todos los mensajes del personal, para responder. */
export function Bandeja() {
  const mensajes = useSugerencias('todas');
  const [filtro, setFiltro] = useState<FiltroBandeja>('sin-responder');

  if (mensajes.isPending) return <Cargando />;
  if (mensajes.isError) return <ErrorDeCarga error={mensajes.error} reintentar={() => void mensajes.refetch()} />;

  const cumple = (f: FiltroBandeja, respondida: boolean) => f === 'todas' || (f === 'respondidas') === respondida;
  const cuenta = (f: FiltroBandeja) => mensajes.data.filter((m) => cumple(f, !!m.respuesta)).length;
  const visibles = mensajes.data.filter((m) => cumple(filtro, !!m.respuesta));

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar mensajes">
        {([['sin-responder', 'Sin responder'], ['respondidas', 'Respondidas'], ['todas', 'Todas']] as const).map(([valor, nombre]) => (
          <button key={valor} className={`chip ${filtro === valor ? 'chip-activo' : ''}`} onClick={() => setFiltro(valor)}>{nombre} ({cuenta(valor)})</button>
        ))}
      </div>
      {visibles.length === 0 ? (
        <Vacio titulo={filtro === 'sin-responder' ? 'No hay mensajes por responder' : 'No hay mensajes'}>Los mensajes del personal llegan aquí.</Vacio>
      ) : (
        <ul className="grid gap-3">
          {visibles.map((m) => <MensajeBandeja key={m.id} m={m} />)}
        </ul>
      )}
    </div>
  );
}

type Fila = NonNullable<ReturnType<typeof useSugerencias>['data']>[number];

function MensajeBandeja({ m }: { m: Fila }) {
  const enLinea = useEnLinea();
  const queryClient = useQueryClient();
  const [editando, setEditando] = useState(!m.respuesta);
  const [respuesta, setRespuesta] = useState(m.respuesta ?? '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    const { error } = await supabase.from('sugerencias').update({ respuesta: respuesta.trim() }).eq('id', m.id).select('id').single();
    setGuardando(false);
    if (error) {
      setError(mensajeDeError(error));
      return;
    }
    setEditando(false);
    void queryClient.invalidateQueries({ queryKey: ['sugerencias'] });
  };

  return (
    <li className="tarjeta grid gap-2 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <PillTipo tipo={m.tipo} />
        <span className="font-semibold">{m.autor?.nombre}</span>
        <span className="text-tenue">{m.autor?.correo}</span>
        <span className="ml-auto text-tenue">{fmtFechaHora(m.creado_en)}</span>
      </div>
      <p className="whitespace-pre-wrap">{m.mensaje}</p>
      {editando ? (
        <form onSubmit={(e) => void guardar(e)} className="grid gap-2">
          <label className="grid gap-1">
            <span className="etiqueta">Respuesta</span>
            <textarea className="campo min-h-20" value={respuesta} maxLength={MAXIMO} onChange={(e) => setRespuesta(e.target.value)} disabled={guardando} />
          </label>
          {error && <Aviso tipo="error">{error}</Aviso>}
          <div className="flex gap-2">
            <button type="submit" className="boton-principal" disabled={!enLinea || guardando || !respuesta.trim()}>{guardando ? 'Guardando…' : 'Responder'}</button>
            {m.respuesta && <button type="button" className="boton" onClick={() => { setRespuesta(m.respuesta ?? ''); setEditando(false); }}>Cancelar</button>}
          </div>
        </form>
      ) : (
        <div className="grid gap-1 rounded-md bg-suave p-3 text-sm">
          <span className="text-xs font-semibold text-tenue">Respondió {m.respondio?.nombre} · {fmtFechaHora(m.respondida_en)}</span>
          <p className="whitespace-pre-wrap">{m.respuesta}</p>
          <button type="button" className="justify-self-start text-xs font-medium text-tenue underline hover:text-tinta" onClick={() => setEditando(true)}>Cambiar respuesta</button>
        </div>
      )}
    </li>
  );
}
