import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtFecha, fmtFechaHora, fmtUsd, hoySV, nombreRol } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { useEnLinea } from '../lib/useEnLinea';
import { leerNumero } from '../catalogo/api';
import { useProyecto, type ProyectoActual } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Llave, Vacio } from '../ui/Estados';
import {
  CONDICIONES, ESTADOS, ESTADOS_SOLICITUD, nombreCondicion, nombreEstado, puedeCambiar, puedeDarDeAlta, puedeDespachar, puedeEditarFicha, puedePrestar,
  puedeSolicitar, refrescarHerramientas, useDestinos, useEquipoProyecto, useFicha,
  type CondicionHerramienta, type EstadoHerramienta, type Ficha, type Herramienta,
} from './api';
import { EstadoPill } from './Herramientas';
import { FormSolicitar, SolicitudesPendientes } from './Solicitudes';
import { useSesion } from '../auth/sesion';

type Panel = 'prestar' | 'devolver' | 'cambiar' | 'editar' | 'solicitar' | null;

export function FichaHerramienta() {
  const { herramientaId } = useParams();
  const proyecto = useProyecto();
  if (!herramientaId) return <AltaHerramienta proyecto={proyecto} />;
  return <VerHerramienta id={herramientaId} proyecto={proyecto} />;
}

function Encabezado({ volver, children }: { volver: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <Link to={volver} className="text-sm text-tenue hover:text-tinta">← Herramientas</Link>
      {children}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Alta
// -----------------------------------------------------------------------------
function AltaHerramienta({ proyecto }: { proyecto: ProyectoActual }) {
  const raiz = `/p/${proyecto.id}/herramientas`;
  if (!puedeDarDeAlta(proyecto)) {
    return (
      <div className="grid gap-4">
        <Encabezado volver={raiz}><h1 className="text-2xl font-bold">Alta de herramienta</h1></Encabezado>
        <Aviso>Dan de alta herramientas el administrador y el supervisor general, bodeguero o residente del proyecto activo.</Aviso>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <Encabezado volver={raiz}>
        <h1 className="text-2xl font-bold">Alta de herramienta</h1>
        <p className="text-sm text-tenue">Queda en {proyecto.codigo}, disponible para asignar o para que el equipo la pida desde la app.</p>
      </Encabezado>
      <FormFicha proyecto={proyecto} />
    </div>
  );
}

function FormFicha({ proyecto, herramienta, listo }: { proyecto: ProyectoActual; herramienta?: Herramienta; listo?: (texto: string) => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const enLinea = useEnLinea();
  const [codigo, setCodigo] = useState(herramienta?.codigo ?? '');
  const [nombre, setNombre] = useState(herramienta?.nombre ?? '');
  const [marca, setMarca] = useState(herramienta?.marca ?? '');
  const [modelo, setModelo] = useState(herramienta?.modelo ?? '');
  const [serie, setSerie] = useState(herramienta?.serie ?? '');
  const [valor, setValor] = useState(herramienta?.valor_referencia != null ? String(herramienta.valor_referencia) : '');
  const [notas, setNotas] = useState(herramienta?.notas ?? '');
  const [enEmpresa, setEnEmpresa] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const verCostos = proyecto.permisos.verCostos;

  // Código sugerido: el siguiente HER-0000 de toda la empresa.
  useEffect(() => {
    if (herramienta) return;
    let vigente = true;
    void supabase.rpc('siguiente_codigo_herramienta').then(({ data }) => {
      if (vigente && data) setCodigo((c) => c || data);
    });
    return () => { vigente = false; };
  }, [herramienta]);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!herramienta && !codigo.trim()) return setError('Escribe el código de la herramienta.');
    if (!nombre.trim()) return setError('Escribe el nombre de la herramienta.');
    const v = valor.trim() ? leerNumero(valor) : null;
    if (valor.trim() && (v == null || v < 0)) return setError('El valor de referencia debe ser un número mayor o igual que cero.');
    setError(null);
    setGuardando(true);
    const datos = {
      nombre, marca, modelo, serie, notas,
      ...(verCostos ? { valor_referencia: v } : {}),
    };
    if (herramienta) {
      const { error: err } = await supabase.from('herramientas').update(datos).eq('id', herramienta.id).select('id').single();
      setGuardando(false);
      if (err) return setError(mensajeDeError(err));
      await refrescarHerramientas(qc);
      listo?.('Ficha actualizada.');
      return;
    }
    const { data, error: err } = await supabase
      .from('herramientas')
      .insert({ ...datos, codigo, proyecto_id: proyecto.permisos.esAdmin && enEmpresa ? null : proyecto.id })
      .select('id')
      .single();
    setGuardando(false);
    if (err) return setError(err.code === '23505' ? `Ya existe una herramienta con el código «${codigo.trim().toUpperCase()}». Usa otro.` : mensajeDeError(err));
    await refrescarHerramientas(qc);
    navigate(`/p/${proyecto.id}/herramientas/${data.id}`, { state: { recien: true } });
  }

  const pre = herramienta ? `her-${herramienta.id.slice(0, 8)}` : 'her-nueva';
  return (
    <form className="tarjeta grid gap-3 p-4" onSubmit={guardar}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        <label className="grid gap-1">
          <span className="etiqueta">Código</span>
          <input id={`${pre}-codigo`} className="campo font-mono uppercase" autoComplete="off" value={codigo} disabled={!!herramienta} onChange={(e) => setCodigo(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Nombre</span>
          <input id={`${pre}-nombre`} className="campo" autoComplete="off" required value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Taladro percutor 1/2&quot;" />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1">
          <span className="etiqueta">Marca (opcional)</span>
          <input id={`${pre}-marca`} className="campo" autoComplete="off" value={marca} onChange={(e) => setMarca(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Modelo (opcional)</span>
          <input id={`${pre}-modelo`} className="campo" autoComplete="off" value={modelo} onChange={(e) => setModelo(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Serie (opcional)</span>
          <input id={`${pre}-serie`} className="campo" autoComplete="off" value={serie} onChange={(e) => setSerie(e.target.value)} />
        </label>
      </div>
      {verCostos && (
        <label className="grid gap-1 sm:max-w-xs">
          <span className="etiqueta">Valor de referencia en USD (opcional) <Llave /></span>
          <input id={`${pre}-valor`} className="campo" inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => setValor(e.target.value)} />
        </label>
      )}
      <label className="grid gap-1">
        <span className="etiqueta">Notas (opcional)</span>
        <textarea id={`${pre}-notas`} className="campo" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Accesorios, maletín, cargador…" />
      </label>
      {!herramienta && proyecto.permisos.esAdmin && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={enEmpresa} onChange={(e) => setEnEmpresa(e.target.checked)} />
          Dejarla en la bodega de la empresa (sin proyecto)
        </label>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button className="boton-principal" type="submit" disabled={guardando || !enLinea}>{guardando ? 'Guardando…' : herramienta ? 'Guardar cambios' : 'Dar de alta'}</button>
        {herramienta && listo && <button type="button" className="boton" onClick={() => listo('')}>Cancelar</button>}
      </div>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Ficha
// -----------------------------------------------------------------------------
function VerHerramienta({ id, proyecto }: { id: string; proyecto: ProyectoActual }) {
  const consulta = useFicha(id);
  const recien = (useLocation().state as { recien?: boolean } | null)?.recien;
  const [panel, setPanel] = useState<Panel>(null);
  const [aviso, setAviso] = useState<string | null>(recien ? 'Herramienta dada de alta.' : null);
  const { perfil } = useSesion();
  useCambiosEnVivo(proyecto.id, ['herramientas', 'solicitudes_herramienta'], [['herramientas', 'ficha', id]]);
  const raiz = `/p/${proyecto.id}/herramientas`;

  if (consulta.isPending) return <Cargando />;
  if (consulta.isError) return <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} />;
  if (!consulta.data) {
    return (
      <div className="grid gap-4">
        <Encabezado volver={raiz}><h1 className="text-2xl font-bold">Herramienta</h1></Encabezado>
        <Vacio titulo="Herramienta no disponible">No existe o está en un proyecto al que no tienes acceso.</Vacio>
      </div>
    );
  }

  const { ficha, vista } = consulta.data;
  const h = ficha;
  const ubicacion = h.proyecto_id === null ? 'Bodega de la empresa' : h.proyecto_id === proyecto.id ? `${proyecto.codigo} · ${proyecto.nombre}` : vista.proyecto_nombre ?? 'Otro proyecto';
  const prestar = puedePrestar(h, proyecto);
  const cambiar = puedeCambiar(h, proyecto) && h.estado !== 'prestada';
  const editar = puedeEditarFicha(h, proyecto);
  const pendientes = consulta.data.solicitudes.filter((s) => s.estado === 'pendiente');
  const miPendiente = pendientes.find((s) => s.solicitado_por === perfil?.id);
  const pedir = puedeSolicitar(h, proyecto) && !miPendiente;

  function listo(texto: string) {
    setPanel(null);
    setAviso(texto || null);
  }
  const abrir = (p: Panel) => { setAviso(null); setPanel(panel === p ? null : p); };

  return (
    <div className="grid gap-4">
      <Encabezado volver={raiz}>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">{h.nombre}</h1>
          <EstadoPill h={vista} />
        </div>
        <p className="font-mono text-sm text-tenue">{h.codigo}</p>
      </Encabezado>

      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {h.proyecto_id !== null && h.proyecto_id !== proyecto.id && (
        <Aviso>Esta herramienta está en {vista.proyecto_nombre ?? 'otro proyecto'}. Para prestarla o moverla, ábrela desde ese proyecto.</Aviso>
      )}

      <div className="grid gap-4">
        <section className="tarjeta grid content-start gap-3 p-4">
          <Dato nombre="Ubicación">{ubicacion}</Dato>
          <Dato nombre="Estado">{nombreEstado(h.estado)}</Dato>
          {(h.marca || h.modelo) && <Dato nombre="Marca y modelo">{[h.marca, h.modelo].filter(Boolean).join(' · ')}</Dato>}
          {h.serie && <Dato nombre="Serie">{h.serie}</Dato>}
          {proyecto.permisos.verCostos && h.valor_referencia != null && <Dato nombre={<>Valor de referencia <Llave /></>}>{fmtUsd(Number(h.valor_referencia))}</Dato>}
          {h.notas && <Dato nombre="Notas">{h.notas}</Dato>}
          {h.estado === 'prestada' && (
            <div className={`rounded-md px-3 py-2 text-sm ${vista.vencida ? 'bg-error-fondo text-error' : 'bg-alerta-fondo text-alerta'}`}>
              Prestada a <b>{vista.responsable ?? '—'}</b> desde el {fmtFecha(vista.entregado_en)}
              {vista.devolver_antes_de && <>; {vista.vencida ? 'debía volver' : 'debe volver'} antes del <b>{fmtFecha(vista.devolver_antes_de)}</b></>}.
            </div>
          )}
        </section>
      </div>

      {miPendiente && (
        <Aviso tipo="alerta">
          Tu solicitud del {fmtFechaHora(miPendiente.solicitado_en)} está pendiente: el bodeguero o el residente te la entrega.{' '}
          <Link to={`/p/${proyecto.id}/herramientas`} className="underline">Ver mis solicitudes</Link>
        </Aviso>
      )}
      {puedeDespachar(proyecto) && h.proyecto_id === proyecto.id && <SolicitudesPendientes solicitudes={pendientes} proyectoId={proyecto.id} conHerramienta={false} />}

      {(prestar || cambiar || editar || pedir) && (
        <div className="flex flex-wrap gap-2">
          {pedir && <button type="button" className={panel === 'solicitar' ? 'boton' : 'boton-principal'} onClick={() => abrir('solicitar')}>Pedir esta herramienta</button>}
          {prestar && h.estado === 'disponible' && <button type="button" className={panel === 'prestar' ? 'boton' : 'boton-principal'} onClick={() => abrir('prestar')}>Asignar a una persona</button>}
          {prestar && h.estado === 'prestada' && <button type="button" className={panel === 'devolver' ? 'boton' : 'boton-principal'} onClick={() => abrir('devolver')}>Recibir devolución</button>}
          {cambiar && (
            <button type="button" className="boton" onClick={() => abrir('cambiar')}>
              {h.proyecto_id === null && !proyecto.permisos.esAdmin ? `Traer a ${proyecto.codigo}` : 'Cambiar estado o trasladar'}
            </button>
          )}
          {editar && <button type="button" className="boton" onClick={() => abrir('editar')}>Editar ficha</button>}
        </div>
      )}
      {h.estado === 'prestada' && !prestar && puedeCambiar(h, proyecto) && (
        <p className="text-sm text-tenue">Para cambiarla de estado o trasladarla, primero se registra la devolución.</p>
      )}

      {panel === 'solicitar' && <FormSolicitar herramienta={h} listo={listo} />}
      {panel === 'prestar' && <FormPrestar herramienta={h} proyecto={proyecto} listo={listo} />}
      {panel === 'devolver' && <FormDevolver herramienta={h} listo={listo} />}
      {panel === 'cambiar' && <FormCambiar herramienta={h} proyecto={proyecto} listo={listo} />}
      {panel === 'editar' && <FormFicha proyecto={proyecto} herramienta={h} listo={listo} />}

      <Historial datos={consulta.data} />
    </div>
  );
}

function Dato({ nombre, children }: { nombre: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-xs text-tenue">{nombre}</span>
      <span>{children}</span>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Prestar, devolver, cambiar
// -----------------------------------------------------------------------------
const OTRA = '__otra__';

function FormPrestar({ herramienta, proyecto, listo }: { herramienta: Herramienta; proyecto: ProyectoActual; listo: (t: string) => void }) {
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const equipo = useEquipoProyecto(proyecto.id);
  const [persona, setPersona] = useState('');
  const [nombre, setNombre] = useState('');
  const [hasta, setHasta] = useState('');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!persona) return setError('Elige a quién se le presta.');
    if (persona === OTRA && !nombre.trim()) return setError('Escribe el nombre de quien la lleva.');
    if (hasta && hasta < hoySV()) return setError('La fecha de devolución no puede ser anterior a hoy.');
    setError(null);
    setGuardando(true);
    const { error: err } = await supabase.rpc('prestar_herramienta', {
      p_herramienta: herramienta.id,
      p_responsable_usuario: persona === OTRA ? undefined : persona,
      p_responsable_nombre: persona === OTRA ? nombre.trim() : undefined,
      p_devolver_antes_de: hasta || undefined,
      p_notas: notas.trim() || undefined,
    });
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarHerramientas(qc);
    const quien = persona === OTRA ? nombre.trim() : equipo.data?.find((m) => m.id === persona)?.nombre;
    listo(`Asignada a ${quien ?? 'la persona elegida'}.`);
  }

  return (
    <form className="tarjeta grid gap-3 border-tinta p-4" onSubmit={guardar}>
      <h2 className="font-semibold">Asignar {herramienta.codigo} a una persona</h2>
      <p className="text-sm text-tenue">Para cuando alguien la pide en persona. Queda registrada a su nombre hasta que la devuelva.</p>
      <label className="grid gap-1">
        <span className="etiqueta">¿A quién?</span>
        <select id="prestar-persona" className="campo" value={persona} onChange={(e) => setPersona(e.target.value)}>
          <option value="">Elige…</option>
          {(equipo.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.nombre} ({nombreRol(m.rol)})</option>)}
          <option value={OTRA}>Otra persona (sin usuario en la app)</option>
        </select>
      </label>
      {persona === OTRA && (
        <label className="grid gap-1">
          <span className="etiqueta">Nombre de quien la lleva</span>
          <input id="prestar-nombre" className="campo" autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
      )}
      <label className="grid gap-1 sm:max-w-xs">
        <span className="etiqueta">Devolver antes de (opcional)</span>
        <input id="prestar-hasta" className="campo" type="date" min={hoySV()} value={hasta} onChange={(e) => setHasta(e.target.value)} />
      </label>
      <label className="grid gap-1">
        <span className="etiqueta">Notas (opcional)</span>
        <input id="prestar-notas" className="campo" autoComplete="off" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Para qué la lleva, accesorios que van con ella…" />
      </label>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex gap-2">
        <button className="boton-principal" type="submit" disabled={guardando || !enLinea}>{guardando ? 'Guardando…' : 'Registrar entrega'}</button>
        <button type="button" className="boton" onClick={() => listo('')}>Cancelar</button>
      </div>
    </form>
  );
}

function FormDevolver({ herramienta, listo }: { herramienta: Herramienta; listo: (t: string) => void }) {
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const [condicion, setCondicion] = useState<CondicionHerramienta>('buena');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (condicion !== 'buena' && !notas.trim()) return setError(condicion === 'danada' ? 'Describe el daño.' : 'Describe qué pasó con la herramienta.');
    setError(null);
    setGuardando(true);
    const { error: err } = await supabase.rpc('devolver_herramienta', { p_herramienta: herramienta.id, p_condicion: condicion, p_notas: notas.trim() || undefined });
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarHerramientas(qc);
    listo(condicion === 'buena' ? 'Devolución registrada: queda disponible.' : `Devolución registrada: queda como «${condicion === 'danada' ? 'Dañada' : 'Extraviada'}».`);
  }

  return (
    <form className="tarjeta grid gap-3 border-tinta p-4" onSubmit={guardar}>
      <h2 className="font-semibold">Recibir {herramienta.codigo}</h2>
      <fieldset className="grid gap-2">
        <legend className="etiqueta mb-1">¿En qué estado vuelve?</legend>
        {CONDICIONES.map((c) => (
          <label key={c.valor} className="flex items-center gap-2">
            <input type="radio" name="condicion" value={c.valor} checked={condicion === c.valor} onChange={() => setCondicion(c.valor)} />
            {c.nombre}
          </label>
        ))}
      </fieldset>
      <label className="grid gap-1">
        <span className="etiqueta">{condicion === 'buena' ? 'Notas (opcional)' : 'Qué pasó (obligatorio)'}</span>
        <input id="devolver-notas" className="campo" autoComplete="off" value={notas} onChange={(e) => setNotas(e.target.value)} />
      </label>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex gap-2">
        <button className="boton-principal" type="submit" disabled={guardando || !enLinea}>{guardando ? 'Guardando…' : 'Registrar devolución'}</button>
        <button type="button" className="boton" onClick={() => listo('')}>Cancelar</button>
      </div>
    </form>
  );
}

const EMPRESA = '__empresa__';

function FormCambiar({ herramienta, proyecto, listo }: { herramienta: Herramienta; proyecto: ProyectoActual; listo: (t: string) => void }) {
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const esAdmin = proyecto.permisos.esAdmin;
  const destinos = useDestinos(esAdmin);
  // Desde la bodega de la empresa, quien no es admin solo puede traerla a este proyecto.
  const soloTraer = herramienta.proyecto_id === null && !esAdmin;
  const [estado, setEstado] = useState<EstadoHerramienta>(soloTraer ? 'disponible' : herramienta.estado);
  const [destino, setDestino] = useState(soloTraer ? proyecto.id : herramienta.proyecto_id ?? EMPRESA);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const opciones = [
    ...(destinos.data ?? []).filter((d) => d.id !== proyecto.id),
    { id: proyecto.id, codigo: proyecto.codigo, nombre: proyecto.nombre },
  ].sort((a, b) => a.codigo.localeCompare(b.codigo, 'es'));

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!motivo.trim()) return setError('Escribe el motivo del cambio.');
    const nuevoProyecto = destino === EMPRESA ? null : destino;
    if (estado === herramienta.estado && nuevoProyecto === herramienta.proyecto_id) return setError('No cambiaste ni el estado ni la ubicación.');
    if (estado === 'baja' && !window.confirm(`¿Dar de baja ${herramienta.codigo}? Deja de aparecer en la lista, pero su historial se conserva.`)) return;
    setError(null);
    setGuardando(true);
    const { error: err } = await supabase.rpc('cambiar_herramienta', {
      p_herramienta: herramienta.id,
      p_estado: estado,
      p_proyecto: nuevoProyecto as string,
      p_motivo: motivo.trim(),
    });
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarHerramientas(qc);
    const lugar = nuevoProyecto === null ? 'la bodega de la empresa' : opciones.find((o) => o.id === nuevoProyecto)?.codigo ?? 'otro proyecto';
    listo(nuevoProyecto !== herramienta.proyecto_id ? `Trasladada a ${lugar}.` : `Estado cambiado a «${nombreEstado(estado)}».`);
  }

  return (
    <form className="tarjeta grid gap-3 border-tinta p-4" onSubmit={guardar}>
      <h2 className="font-semibold">{soloTraer ? `Traer ${herramienta.codigo} a ${proyecto.codigo}` : `Cambiar estado o trasladar ${herramienta.codigo}`}</h2>
      {!soloTraer && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">
            <span className="etiqueta">Estado</span>
            <select id="cambiar-estado" className="campo" value={estado} onChange={(e) => setEstado(e.target.value as EstadoHerramienta)}>
              {ESTADOS.filter((x) => x.valor !== 'prestada').map((x) => <option key={x.valor} value={x.valor}>{x.nombre}</option>)}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Ubicación</span>
            <select id="cambiar-destino" className="campo" value={destino} onChange={(e) => setDestino(e.target.value)}>
              {opciones.map((o) => <option key={o.id} value={o.id}>{o.codigo} · {o.nombre}</option>)}
              <option value={EMPRESA}>Bodega de la empresa</option>
            </select>
          </label>
        </div>
      )}
      <label className="grid gap-1">
        <span className="etiqueta">Motivo</span>
        <input id="cambiar-motivo" className="campo" autoComplete="off" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={soloTraer ? 'Ej.: se necesita en la obra' : 'Ej.: enviada a reparar, reparada, se necesita en otra obra'} />
      </label>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex gap-2">
        <button className="boton-principal" type="submit" disabled={guardando || !enLinea}>{guardando ? 'Guardando…' : soloTraer ? 'Traer' : 'Guardar cambio'}</button>
        <button type="button" className="boton" onClick={() => listo('')}>Cancelar</button>
      </div>
    </form>
  );
}

// -----------------------------------------------------------------------------
// Historial
// -----------------------------------------------------------------------------
type Evento = { clave: string; fecha: string; titulo: string; detalle: string };

function Historial({ datos }: { datos: Ficha }) {
  const eventos: Evento[] = [];
  for (const p of datos.prestamos) {
    if (p.devuelto_en) {
      eventos.push({
        clave: `d-${p.prestamo_id}`,
        fecha: p.devuelto_en,
        titulo: `Devuelta: ${nombreCondicion(p.condicion ?? '')}`,
        detalle: [`la devolvió ${p.responsable ?? '—'}`, p.recibido_por && `recibió ${p.recibido_por}`, p.notas].filter(Boolean).join(' · '),
      });
    }
    eventos.push({
      clave: `p-${p.prestamo_id}`,
      fecha: p.entregado_en!,
      titulo: `Entregada a ${p.responsable ?? '—'}`,
      detalle: [p.entregado_por && `entregó ${p.entregado_por}`, p.devolver_antes_de && `para devolver antes del ${fmtFecha(p.devolver_antes_de)}`].filter(Boolean).join(' · '),
    });
  }
  for (const s of datos.solicitudes) {
    eventos.push({
      clave: `s-${s.id}`,
      fecha: s.solicitado_en!,
      titulo: `Pedida por ${s.solicitante ?? '—'}`,
      detalle: [s.notas, s.devolver_antes_de && `hasta el ${fmtFecha(s.devolver_antes_de)}`].filter(Boolean).join(' · '),
    });
    if (s.estado === 'rechazada' || s.estado === 'cancelada') {
      eventos.push({
        clave: `s2-${s.id}`,
        fecha: s.atendido_en!,
        titulo: `Solicitud ${ESTADOS_SOLICITUD[s.estado].nombre.toLowerCase()}`,
        detalle: s.estado === 'rechazada' ? [s.respuesta, s.atendido_por && `por ${s.atendido_por}`].filter(Boolean).join(' · ') : `la canceló ${s.solicitante ?? '—'}`,
      });
    }
  }
  for (const c of datos.cambios) {
    const traslado = c.de_proyecto_id !== c.a_proyecto_id;
    const lugar = (codigo: string | null, id: string | null) => (id === null ? 'bodega de la empresa' : codigo ?? 'otro proyecto');
    eventos.push({
      clave: `c-${c.id}`,
      fecha: c.registrado_en!,
      titulo: [
        traslado && `Trasladada de ${lugar(c.de_proyecto, c.de_proyecto_id)} a ${lugar(c.a_proyecto, c.a_proyecto_id)}`,
        c.de_estado !== c.a_estado && `${nombreEstado(c.de_estado!)} → ${nombreEstado(c.a_estado!)}`,
      ].filter(Boolean).join(' · ') || 'Cambio registrado',
      detalle: [c.motivo, c.registrado_por && `por ${c.registrado_por}`].filter(Boolean).join(' · '),
    });
  }
  eventos.sort((a, b) => b.fecha.localeCompare(a.fecha));

  return (
    <section className="grid gap-2">
      <h2 className="font-semibold">Historial</h2>
      {eventos.length === 0 ? (
        <p className="text-sm text-tenue">Todavía no se ha pedido, entregado ni movido.</p>
      ) : (
        <ol className="tarjeta divide-y divide-linea">
          {eventos.map((e) => (
            <li key={e.clave} className="grid gap-0.5 px-3 py-2.5">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-medium">{e.titulo}</span>
                <span className="text-xs text-tenue">{fmtFechaHora(e.fecha)}</span>
              </span>
              {e.detalle && <span className="text-sm text-tenue">{e.detalle}</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
