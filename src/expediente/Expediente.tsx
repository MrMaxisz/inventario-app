import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSesion } from '../auth/sesion';
import { useFrentes } from '../frentes/api';
import { mensajeDeError } from '../lib/errores';
import { fmtFechaHora, fmtNumero } from '../lib/formato';
import { supabase } from '../lib/supabase';
import { useEnLinea } from '../lib/useEnLinea';
import { useProyecto, type ProyectoActual } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { puedeSubirExpediente, puedeVerExpediente } from '../usuarios/permisos';
import { descargarDocumento, MIME_DOCUMENTO, subirArchivoExpediente, TIPOS_DOCUMENTO, useDocumentos, validarArchivo, type Documento } from './api';

type TipoDocumento = keyof typeof TIPOS_DOCUMENTO;
const tipos = Object.entries(TIPOS_DOCUMENTO) as [TipoDocumento, string][];

export function Expediente() {
  const proyecto = useProyecto();
  if (!puedeVerExpediente(proyecto.permisos)) return <Aviso>No tienes acceso al expediente.</Aviso>;
  return <ExpedienteProyecto key={proyecto.id} proyecto={proyecto} />;
}

function ExpedienteProyecto({ proyecto }: { proyecto: ProyectoActual }) {
  const { perfil } = useSesion();
  const documentos = useDocumentos(proyecto.id);
  const [tipo, setTipo] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const archivado = proyecto.estado === 'archivado';
  const puedeSubir = !archivado && puedeSubirExpediente(proyecto.permisos);
  const gestor = proyecto.permisos.esAdmin || proyecto.permisos.rol === 'gerente';
  const visibles = (documentos.data ?? []).filter((d) =>
    (!tipo || tipo === d.tipo) && d.nombre.toLocaleLowerCase('es-SV').includes(busqueda.trim().toLocaleLowerCase('es-SV')));

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Expediente</h1>
        {puedeSubir && !subiendo && <button type="button" className="boton-principal" onClick={() => setSubiendo(true)}>Subir documento</button>}
      </div>
      {archivado && <Aviso>Proyecto archivado: solo consulta</Aviso>}
      {puedeSubir && subiendo && <FormDocumento proyecto={proyecto.id} cerrar={() => setSubiendo(false)} />}
      <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <label className="grid gap-1">
          <span className="etiqueta">Filtrar por tipo</span>
          <select className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos los tipos</option>
            {tipos.map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Buscar por nombre</span>
          <input className="campo" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </label>
      </div>
      {documentos.isPending && <Cargando />}
      {documentos.isError && <ErrorDeCarga error={documentos.error} reintentar={() => void documentos.refetch()} />}
      {documentos.isSuccess && visibles.length === 0 && <Vacio titulo={busqueda.trim() || tipo ? 'No hay documentos con esos filtros' : 'Todavía no hay documentos'} />}
      {tipos.map(([valor, nombre]) => {
        const filas = visibles.filter((d) => d.tipo === valor);
        if (!filas.length) return null;
        return (
          <section key={valor} aria-labelledby={'documentos-' + valor} className="grid gap-2">
            <h2 id={'documentos-' + valor} className="font-semibold">{nombre}</h2>
            <ul className="tarjeta divide-y divide-linea">
              {filas.map((d) => <FilaDocumento key={d.id} documento={d} proyecto={proyecto.id}
                puedeQuitar={!archivado && (gestor || d.subido_por === perfil?.id)} />)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function FormDocumento({ proyecto, cerrar }: { proyecto: string; cerrar: () => void }) {
  const frentes = useFrentes(proyecto);
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [ruta, setRuta] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function elegir(nuevo: File | null) {
    setArchivo(null);
    setRuta(null);
    setError(null);
    if (!nuevo) return;
    try {
      validarArchivo(nuevo);
      setArchivo(nuevo);
      setNombre(nuevo.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || nuevo.name);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  }

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado || !enLinea || !archivo) return;
    const datos = new FormData(e.currentTarget);
    if (!nombre.trim()) { setError('Escribe el nombre del documento.'); return; }
    setOcupado(true);
    setError(null);
    try {
      const cargada = ruta ?? await subirArchivoExpediente(proyecto, archivo);
      setRuta(cargada);
      const { error: fallo } = await supabase.rpc('registrar_documento', {
        p_proyecto: proyecto, p_tipo: String(datos.get('tipo')), p_nombre: nombre,
        p_archivo_nombre: archivo.name, p_ruta: cargada, p_mime: validarArchivo(archivo).mime, p_tamano: archivo.size,
        p_frente: String(datos.get('frente') || '') || undefined,
        p_periodo: String(datos.get('periodo') || '') || undefined, p_notas: String(datos.get('notas') || '') || undefined,
      });
      if (fallo) throw fallo;
      await qc.invalidateQueries({ queryKey: ['expediente', proyecto] });
      cerrar();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className="tarjeta grid gap-3 p-4" onSubmit={(e) => void guardar(e)}>
      <h2 className="font-semibold">Subir documento</h2>
      <fieldset className="grid gap-3" disabled={ocupado}>
        <label className="grid gap-1">
          <span className="etiqueta">Archivo</span>
          <input className="campo" required type="file" autoFocus aria-describedby="expediente-formatos"
            accept={Object.keys(MIME_DOCUMENTO).map((ext) => '.' + ext).join(',')} onChange={(e) => elegir(e.target.files?.[0] ?? null)} />
          <span id="expediente-formatos" className="text-xs text-tenue">PDF, XLSX, XLS, CSV, DOCX, JPG, PNG o WEBP. Máximo 10 MB.</span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1"><span className="etiqueta">Tipo</span>
            <select className="campo" name="tipo" defaultValue="planilla">{tipos.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}</select>
          </label>
          <label className="grid gap-1"><span className="etiqueta">Nombre</span>
            <input className="campo" required value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </label>
          <label className="grid gap-1"><span className="etiqueta">Período (opcional)</span>
            <input className="campo" name="periodo" maxLength={100} placeholder="Ej. Semana 49" />
          </label>
          <label className="grid gap-1"><span className="etiqueta">Nivel o frente (opcional)</span>
            <select className="campo" name="frente">
              <option value="">Sin frente</option>
              {(frentes.data ?? []).map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
            </select>
          </label>
        </div>
        {frentes.isError && <ErrorDeCarga error={frentes.error} reintentar={() => void frentes.refetch()} />}
        <label className="grid gap-1"><span className="etiqueta">Notas (opcional)</span><textarea className="campo" name="notas" rows={2} /></label>
      </fieldset>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!enLinea && <Aviso>Vuelve a conectarte para subir el documento.</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="boton-principal" disabled={ocupado || !enLinea || !archivo}>{ocupado ? 'Guardando…' : 'Guardar documento'}</button>
        <button type="button" className="boton" disabled={ocupado} onClick={cerrar}>Cancelar</button>
      </div>
    </form>
  );
}

function FilaDocumento({ documento: d, proyecto, puedeQuitar }: { documento: Documento; proyecto: string; puedeQuitar: boolean }) {
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function ejecutar(accion: () => Promise<void>) {
    if (!enLinea || ocupado) return;
    setOcupado(true);
    setError(null);
    try { await accion(); }
    catch (err) { setError(mensajeDeError(err)); }
    finally { setOcupado(false); }
  }

  function quitar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const motivo = String(new FormData(e.currentTarget).get('motivo') ?? '').trim();
    if (!motivo) { setError('Escribe el motivo para quitar el documento.'); return; }
    void ejecutar(async () => {
      const { error: fallo } = await supabase.rpc('eliminar_documento', { p_documento: d.id, p_motivo: motivo });
      if (fallo) throw fallo;
      await qc.invalidateQueries({ queryKey: ['expediente', proyecto] });
      setConfirmando(false);
    });
  }

  return (
    <li className="grid gap-2 p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="wrap-break-word font-semibold">{d.nombre}</p>
          <p className="text-sm text-tenue">{d.periodo || 'Sin período'} · {d.frente?.nombre ?? 'Sin frente'}</p>
          <p className="text-xs text-tenue">{d.autor?.nombre ?? 'Autor sin nombre'} · {fmtFechaHora(d.subido_en)} · {fmtTamano(d.tamano_bytes)}</p>
          {d.notas && <p className="mt-1 whitespace-pre-wrap text-sm">{d.notas}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="boton" disabled={!enLinea || ocupado} aria-label={'Descargar ' + d.nombre}
            onClick={() => void ejecutar(() => descargarDocumento(d.ruta, d.archivo_nombre))}>Descargar</button>
          {puedeQuitar && !confirmando && <button type="button" className="boton" disabled={!enLinea || ocupado} aria-label={'Quitar ' + d.nombre} onClick={() => setConfirmando(true)}>Quitar</button>}
        </div>
      </div>
      {puedeQuitar && confirmando && (
        <form className="grid gap-2 rounded-md border border-linea p-3" onSubmit={quitar}>
          <p className="text-sm">¿Quieres quitar «{d.nombre}» del expediente?</p>
          <label className="grid gap-1"><span className="etiqueta">Motivo</span>
            <textarea className="campo" name="motivo" rows={2} required autoFocus disabled={ocupado} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="boton-principal" type="submit" disabled={!enLinea || ocupado}>Confirmar que quieres quitarlo</button>
            <button className="boton" type="button" disabled={ocupado} onClick={() => { setConfirmando(false); setError(null); }}>Cancelar</button>
          </div>
        </form>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
    </li>
  );
}

function fmtTamano(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${fmtNumero(Math.round(bytes / 1024 / 1024 * 10) / 10)} MB`;
}
