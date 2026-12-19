import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtFecha } from '../lib/formato';
import { useProyecto } from './proyecto';
import { Aviso, Cargando, ErrorDeCarga, Pill } from '../ui/Estados';
import { enlaceComoLlegar, enlaceMapa, esEnlaceCorto, leerCoordenadas, validas, type Coordenadas } from './coordenadas';
import { BuscarLugar, MapaObra } from './MapaObra';

type Datos = {
  codigo: string; nombre: string; cliente: string | null; ubicacion: string | null;
  fecha_inicio: string | null; fecha_fin: string | null; latitud: number | null; longitud: number | null;
};

const coordenadasDe = (d: Pick<Datos, 'latitud' | 'longitud'>): Coordenadas | null =>
  d.latitud != null && d.longitud != null ? { latitud: Number(d.latitud), longitud: Number(d.longitud) } : null;

/** Datos del proyecto y su ubicación en Google Maps. Todos los ven; el administrador los edita. */
export function DatosProyecto() {
  const proyecto = useProyecto();
  const [editando, setEditando] = useState(false);
  const datos = useQuery({
    queryKey: ['proyecto-datos', proyecto.id],
    queryFn: async (): Promise<Datos> => {
      const { data, error } = await supabase.from('proyectos')
        .select('codigo, nombre, cliente, ubicacion, fecha_inicio, fecha_fin, latitud, longitud')
        .eq('id', proyecto.id).single();
      if (error) throw error;
      return data;
    },
  });

  if (datos.isPending) return <Cargando />;
  if (datos.isError) return <ErrorDeCarga error={datos.error} reintentar={() => void datos.refetch()} />;
  const d = datos.data;
  const c = coordenadasDe(d);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="grid gap-1">
          <h1 className="text-2xl font-bold">Datos del proyecto</h1>
          <p className="text-sm text-tenue">
            {proyecto.permisos.esAdmin ? 'Los cambios los ve todo el equipo al instante.' : 'Los cambia el administrador.'}
          </p>
        </div>
        {proyecto.permisos.esAdmin && !editando && (
          <button type="button" className="boton" onClick={() => setEditando(true)}>Editar datos</button>
        )}
      </div>

      {editando ? <EditarDatos datos={d} cerrar={() => setEditando(false)} /> : (
        <>
          <section className="tarjeta grid gap-3 p-5">
            <dl className="grid gap-3 sm:grid-cols-2">
              <Dato titulo="Código"><span className="font-mono">{d.codigo}</span></Dato>
              <Dato titulo="Nombre">{d.nombre}</Dato>
              <Dato titulo="Cliente">{d.cliente || <span className="text-tenue">Sin indicar</span>}</Dato>
              <Dato titulo="Estado">{proyecto.estado === 'activo' ? <Pill tipo="ok">Activo</Pill> : <Pill>Archivado</Pill>}</Dato>
              <Dato titulo="Fecha de inicio">{d.fecha_inicio ? fmtFecha(d.fecha_inicio) : <span className="text-tenue">Sin indicar</span>}</Dato>
              <Dato titulo="Fecha de fin">{d.fecha_fin ? fmtFecha(d.fecha_fin) : <span className="text-tenue">Sin indicar</span>}</Dato>
            </dl>
          </section>

          <section className="tarjeta grid gap-3 p-5" aria-labelledby="titulo-ubicacion">
            <h2 id="titulo-ubicacion" className="font-semibold">Ubicación</h2>
            <p className="text-sm">{d.ubicacion || <span className="text-tenue">Sin dirección escrita.</span>}</p>
            {c ? (
              <>
                <MapaObra coords={c} alto="h-64" />
                <p className="num text-xs text-tenue">Coordenadas: {c.latitud}, {c.longitud}</p>
                <div className="flex flex-wrap gap-2">
                  <a className="boton-principal" href={enlaceMapa(c)} target="_blank" rel="noopener noreferrer">Abrir en Google Maps</a>
                  <a className="boton" href={enlaceComoLlegar(c)} target="_blank" rel="noopener noreferrer">Cómo llegar</a>
                </div>
              </>
            ) : (
              <p className="text-sm text-tenue">
                Todavía no está marcada en el mapa.{proyecto.permisos.esAdmin ? ' Toca «Editar datos» para ponerla.' : ''}
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="etiqueta">{titulo}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function EditarDatos({ datos, cerrar }: { datos: Datos; cerrar: () => void }) {
  const proyecto = useProyecto();
  const qc = useQueryClient();
  const [codigo, setCodigo] = useState(datos.codigo);
  const [nombre, setNombre] = useState(datos.nombre);
  const [cliente, setCliente] = useState(datos.cliente ?? '');
  const [ubicacion, setUbicacion] = useState(datos.ubicacion ?? '');
  const [inicio, setInicio] = useState(datos.fecha_inicio ?? '');
  const [fin, setFin] = useState(datos.fecha_fin ?? '');
  const [coords, setCoords] = useState<Coordenadas | null>(coordenadasDe(datos));
  const [enlace, setEnlace] = useState('');
  const [leyendo, setLeyendo] = useState<'enlace' | 'gps' | null>(null);
  const [avisoMapa, setAvisoMapa] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function leerEnlace() {
    setAvisoMapa(null);
    const texto = enlace.trim();
    if (!texto) return setAvisoMapa('Pega el enlace de Google Maps o escribe las coordenadas.');
    const directo = leerCoordenadas(texto);
    if (directo) {
      setCoords(directo);
      setEnlace('');
      return;
    }
    if (!esEnlaceCorto(texto)) {
      return setAvisoMapa('No encontré coordenadas. Pega el enlace que da «Compartir» en Google Maps, o escribe las coordenadas así: 13.6929, -89.2182.');
    }
    setLeyendo('enlace');
    const { data, error: err } = await supabase.functions.invoke('ubicacion-mapa', { body: { enlace: texto } });
    setLeyendo(null);
    if (err) {
      const cuerpo = err instanceof FunctionsHttpError ? await err.context.json().catch(() => null) : null;
      return setAvisoMapa(cuerpo?.error ?? 'No se pudo leer el enlace. Inténtalo de nuevo.');
    }
    const c = validas(Number(data?.latitud), Number(data?.longitud));
    if (!c) return setAvisoMapa('No se pudo leer el enlace. Inténtalo de nuevo.');
    setCoords(c);
    setEnlace('');
  }

  function miUbicacion() {
    setAvisoMapa(null);
    if (!('geolocation' in navigator)) return setAvisoMapa('Este dispositivo no da la ubicación.');
    setLeyendo('gps');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLeyendo(null);
        const c = validas(pos.coords.latitude, pos.coords.longitude);
        if (c) setCoords(c);
        if (pos.coords.accuracy > 100) setAvisoMapa(`Ubicación aproximada (± ${Math.round(pos.coords.accuracy)} m). Revísala en Google Maps antes de guardar.`);
      },
      (e) => {
        setLeyendo(null);
        setAvisoMapa(e.code === e.PERMISSION_DENIED
          ? 'No diste permiso para usar tu ubicación. Actívalo en el navegador, o busca el lugar o toca el mapa.'
          : 'Este dispositivo no pudo dar tu ubicación (en computadora es normal). Busca el lugar o toca el mapa.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (fin && inicio && fin < inicio) return setError('La fecha de fin no puede ser antes de la de inicio.');
    setGuardando(true);
    const { error: err } = await supabase.from('proyectos').update({
      codigo: codigo.trim().toUpperCase(),
      nombre: nombre.trim(),
      cliente: cliente.trim() || null,
      ubicacion: ubicacion.trim() || null,
      fecha_inicio: inicio || null,
      fecha_fin: fin || null,
      latitud: coords?.latitud ?? null,
      longitud: coords?.longitud ?? null,
    }).eq('id', proyecto.id);
    setGuardando(false);
    if (err) return setError(err.code === '23505' ? 'Ya existe un proyecto con ese código.' : mensajeDeError(err));
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['proyecto-datos', proyecto.id] }),
      qc.invalidateQueries({ queryKey: ['proyecto', proyecto.id] }),
      qc.invalidateQueries({ queryKey: ['mis-proyectos'] }),
    ]);
    cerrar();
  }

  return (
    <form className="grid gap-5" onSubmit={guardar}>
      <section className="tarjeta grid gap-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1">
            <span className="etiqueta">Código</span>
            <input id="datos-codigo" className="campo font-mono uppercase" required maxLength={20} value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Nombre</span>
            <input id="datos-nombre" className="campo" required value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Cliente (opcional)</span>
            <input id="datos-cliente" className="campo" value={cliente} onChange={(e) => setCliente(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Dirección (opcional)</span>
            <input id="datos-ubicacion" className="campo" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} placeholder="Ej.: Col. Escalón, San Salvador" />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Fecha de inicio (opcional)</span>
            <input id="datos-inicio" className="campo" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Fecha de fin (opcional)</span>
            <input id="datos-fin" className="campo" type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
          </label>
        </div>
      </section>

      <section className="tarjeta grid gap-3 p-5" aria-labelledby="titulo-mapa">
        <div className="grid gap-1">
          <h2 id="titulo-mapa" className="font-semibold">Ubicación en el mapa</h2>
          <p className="text-sm text-tenue">
            Busca el lugar por nombre o <b>toca el mapa</b> en el punto exacto de la obra. Puedes arrastrar el punto para afinarlo.
          </p>
        </div>
        <BuscarLugar elegir={(r) => {
          setCoords(r.coords);
          setAvisoMapa(null);
          // Si no hay dirección escrita, se propone la del lugar encontrado (las tres primeras partes).
          if (!ubicacion.trim()) setUbicacion(r.nombre.split(', ').slice(0, 3).join(', '));
        }} />
        <MapaObra coords={coords} cambiar={(c) => { setCoords(c); setAvisoMapa(null); }} alto="h-80" />
        <details className="grid gap-2">
          <summary className="cursor-pointer text-sm font-medium">Otras formas: enlace de Google Maps, coordenadas o tu ubicación</summary>
          <div className="mt-2 grid gap-3">
        <label className="grid gap-1">
          <span className="etiqueta">Enlace de Google Maps o coordenadas</span>
          <input id="datos-enlace-mapa" className="campo" inputMode="url" value={enlace} onChange={(e) => setEnlace(e.target.value)}
            placeholder="https://maps.app.goo.gl/…  o  13.6929, -89.2182" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="boton" onClick={() => void leerEnlace()} disabled={!!leyendo}>
            {leyendo === 'enlace' ? 'Leyendo…' : 'Usar este enlace'}
          </button>
          <button type="button" className="boton" onClick={miUbicacion} disabled={!!leyendo}>
            {leyendo === 'gps' ? 'Buscando…' : 'Mi ubicación actual'}
          </button>
        </div>
          </div>
        </details>
        {avisoMapa && <Aviso tipo="alerta">{avisoMapa}</Aviso>}
        {coords ? (
          <div className="grid gap-2 rounded-lg border border-linea p-3">
            <p className="num text-sm">Punto elegido: <b>{coords.latitud}, {coords.longitud}</b></p>
            <div className="flex flex-wrap gap-2">
              <a className="boton" href={enlaceMapa(coords)} target="_blank" rel="noopener noreferrer">Revisar en Google Maps</a>
              <button type="button" className="boton" onClick={() => setCoords(null)}>Quitar ubicación</button>
            </div>
          </div>
        ) : <p className="text-sm text-tenue">Todavía sin punto: busca el lugar o toca el mapa.</p>}
      </section>

      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="boton-principal" disabled={guardando || !!leyendo}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
        <button type="button" className="boton" onClick={cerrar} disabled={guardando}>Cancelar</button>
      </div>
    </form>
  );
}
