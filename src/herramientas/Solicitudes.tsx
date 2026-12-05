import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtFecha, fmtFechaHora, hoySV } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { Aviso, Pill } from '../ui/Estados';
import { ESTADOS_SOLICITUD, refrescarHerramientas, type Herramienta, type Solicitud } from './api';

export function PillSolicitud({ estado }: { estado: Solicitud['estado'] }) {
  const e = ESTADOS_SOLICITUD[estado];
  return <Pill tipo={e.pill}>{e.nombre}</Pill>;
}

/** Bodega: solicitudes por atender, con Entregar y Rechazar. */
export function SolicitudesPendientes({ solicitudes, proyectoId, conHerramienta = true }: { solicitudes: Solicitud[]; proyectoId: string; conHerramienta?: boolean }) {
  if (solicitudes.length === 0) return null;
  return (
    <section className="grid gap-2" aria-label="Solicitudes por atender">
      <h2 className="font-semibold">Solicitudes por atender ({solicitudes.length})</h2>
      <ul className="tarjeta divide-y divide-linea border-alerta">
        {solicitudes.map((s) => <Pendiente key={s.id} s={s} proyectoId={proyectoId} conHerramienta={conHerramienta} />)}
      </ul>
    </section>
  );
}

function Pendiente({ s, proyectoId, conHerramienta }: { s: Solicitud; proyectoId: string; conHerramienta: boolean }) {
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const disponible = s.estado_herramienta === 'disponible';

  async function entregar() {
    if (!window.confirm(`¿Entregar ${s.codigo} a ${s.solicitante}? Queda registrada como préstamo a su nombre.`)) return;
    setError(null);
    setOcupado(true);
    const { error: err } = await supabase.rpc('despachar_solicitud_herramienta', { p_solicitud: s.id! });
    setOcupado(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarHerramientas(qc);
  }

  async function rechazar(e: FormEvent) {
    e.preventDefault();
    if (!motivo.trim()) return setError('Escribe el motivo del rechazo.');
    setError(null);
    setOcupado(true);
    const { error: err } = await supabase.rpc('rechazar_solicitud_herramienta', { p_solicitud: s.id!, p_motivo: motivo.trim() });
    setOcupado(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarHerramientas(qc);
  }

  return (
    <li className="grid gap-2 px-3 py-3">
      <div className="grid gap-0.5">
        <span className="font-semibold">
          {conHerramienta ? <Link to={`/p/${proyectoId}/herramientas/${s.herramienta_id}`} className="hover:underline">{s.herramienta}</Link> : s.herramienta}
          <span className="ml-2 font-mono text-xs font-normal text-tenue">{s.codigo}</span>
        </span>
        <span className="text-sm text-tenue">
          La pide <b className="text-tinta">{s.solicitante}</b> · {fmtFechaHora(s.solicitado_en)}
          {s.devolver_antes_de && <> · hasta el {fmtFecha(s.devolver_antes_de)}</>}
        </span>
        {s.notas && <span className="text-sm">«{s.notas}»</span>}
        {!disponible && <span className="text-sm text-alerta">La herramienta no está disponible ahora: recházala o espera a que vuelva.</span>}
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {rechazando ? (
        <form className="flex flex-wrap items-end gap-2" onSubmit={rechazar}>
          <label className="grid min-w-0 flex-1 gap-1">
            <span className="etiqueta">Motivo del rechazo</span>
            <input id={`rechazo-${s.id}`} className="campo" autoComplete="off" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: está en reparación; pídela el lunes" />
          </label>
          <button className="boton" type="submit" disabled={ocupado || !enLinea}>{ocupado ? 'Guardando…' : 'Rechazar'}</button>
          <button type="button" className="text-sm text-tenue underline" onClick={() => setRechazando(false)}>Cancelar</button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="boton-principal" disabled={ocupado || !enLinea || !disponible} onClick={() => void entregar()}>{ocupado ? 'Guardando…' : 'Entregar'}</button>
          <button type="button" className="boton" disabled={ocupado} onClick={() => setRechazando(true)}>Rechazar…</button>
        </div>
      )}
    </li>
  );
}

/** Quien pide: sus solicitudes recientes, con Cancelar mientras estén pendientes. */
export function MisSolicitudes({ solicitudes, proyectoId }: { solicitudes: Solicitud[]; proyectoId: string }) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  if (solicitudes.length === 0) return null;

  async function cancelar(s: Solicitud) {
    if (!window.confirm(`¿Cancelar tu solicitud de ${s.codigo}?`)) return;
    setError(null);
    const { error: err } = await supabase.rpc('cancelar_solicitud_herramienta', { p_solicitud: s.id! });
    if (err) return setError(mensajeDeError(err));
    await refrescarHerramientas(qc);
  }

  return (
    <section className="grid gap-2" aria-label="Mis solicitudes">
      <h2 className="font-semibold">Mis solicitudes</h2>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <ul className="tarjeta divide-y divide-linea">
        {solicitudes.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5">
            <span className="grid min-w-0 gap-0.5">
              <span className="flex flex-wrap items-center gap-2 font-medium">
                <Link to={`/p/${proyectoId}/herramientas/${s.herramienta_id}`} className="hover:underline">{s.herramienta}</Link>
                <PillSolicitud estado={s.estado!} />
              </span>
              <span className="text-sm text-tenue">
                {s.codigo} · pedida el {fmtFechaHora(s.solicitado_en)}
                {s.estado === 'despachada' && s.atendido_por && <> · te la entregó {s.atendido_por}</>}
                {s.estado === 'rechazada' && <> · {s.atendido_por}: «{s.respuesta}»</>}
              </span>
            </span>
            {s.estado === 'pendiente' && <button type="button" className="text-sm text-tenue underline hover:text-tinta" onClick={() => void cancelar(s)}>Cancelar</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Formulario para pedir una herramienta disponible. */
export function FormSolicitar({ herramienta, listo }: { herramienta: Herramienta; listo: (t: string) => void }) {
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const [hasta, setHasta] = useState('');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (hasta && hasta < hoySV()) return setError('La fecha de devolución no puede ser anterior a hoy.');
    setError(null);
    setGuardando(true);
    const { error: err } = await supabase.rpc('solicitar_herramienta', {
      p_herramienta: herramienta.id, p_devolver_antes_de: hasta || undefined, p_notas: notas.trim() || undefined,
    });
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarHerramientas(qc);
    listo('Solicitud enviada. El bodeguero o el residente te la entrega o te avisa si no se puede.');
  }

  return (
    <form className="tarjeta grid gap-3 border-tinta p-4" onSubmit={guardar}>
      <h2 className="font-semibold">Pedir {herramienta.codigo}</h2>
      <label className="grid gap-1 sm:max-w-xs">
        <span className="etiqueta">La devuelvo antes de (opcional)</span>
        <input id="solicitar-hasta" className="campo" type="date" min={hoySV()} value={hasta} onChange={(e) => setHasta(e.target.value)} />
      </label>
      <label className="grid gap-1">
        <span className="etiqueta">Para qué la necesitas (opcional)</span>
        <input id="solicitar-notas" className="campo" autoComplete="off" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej.: tablero del nivel 2" />
      </label>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex gap-2">
        <button className="boton-principal" type="submit" disabled={guardando || !enLinea}>{guardando ? 'Enviando…' : 'Enviar solicitud'}</button>
        <button type="button" className="boton" onClick={() => listo('')}>Cancelar</button>
      </div>
    </form>
  );
}
