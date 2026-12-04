import { useMemo, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { Aviso, Cargando, ErrorDeCarga, Pill, Vacio } from '../ui/Estados';
import { TIPOS_PROVEEDOR, nombreTipoProveedor, refrescarCatalogo, useProveedoresCatalogo, type Proveedor, type TipoProveedor } from './api';

type Filtro = 'activos' | 'desactivados' | 'todos';

export function Proveedores({ puedeCrear, puedeEditar }: { puedeCrear: boolean; puedeEditar: boolean }) {
  const proveedores = useProveedoresCatalogo();
  const [buscar, setBuscar] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('activos');
  const [editando, setEditando] = useState<string | 'nuevo' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const filas = useMemo(() => {
    const texto = buscar.trim().toLowerCase();
    return (proveedores.data ?? []).filter(
      (p) =>
        (filtro === 'todos' || (filtro === 'activos') === p.activo) &&
        (!texto || `${p.nombre} ${p.nit ?? ''} ${p.nrc ?? ''} ${p.contacto ?? ''}`.toLowerCase().includes(texto)),
    );
  }, [proveedores.data, buscar, filtro]);
  const cuenta = (f: Filtro) => (proveedores.data ?? []).filter((p) => f === 'todos' || (f === 'activos') === p.activo).length;

  function listo(texto: string) {
    setEditando(null);
    setAviso(texto);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <input id="buscar-proveedor" className="campo min-w-0 flex-1" placeholder="Buscar por nombre, NIT, NRC o contacto…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        {puedeCrear && editando !== 'nuevo' && <button className="boton-principal" onClick={() => { setAviso(null); setEditando('nuevo'); }}>＋ Nuevo proveedor</button>}
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filtrar proveedores">
        {(['activos', 'desactivados', 'todos'] as Filtro[]).map((f) => (
          <button key={f} className={`chip shrink-0 ${filtro === f ? 'chip-activo' : ''}`} onClick={() => setFiltro(f)}>
            {f === 'activos' ? 'Activos' : f === 'desactivados' ? 'Desactivados' : 'Todos'} ({cuenta(f)})
          </button>
        ))}
      </div>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {editando === 'nuevo' && (
        <FormProveedor existentes={proveedores.data ?? []} cerrar={() => setEditando(null)} listo={() => listo('Proveedor agregado. Ya aparece en las entradas y compras de todos los proyectos.')} />
      )}

      {proveedores.isPending ? <Cargando /> : proveedores.isError ? <ErrorDeCarga error={proveedores.error} reintentar={() => void proveedores.refetch()} /> : filas.length === 0 ? (
        <Vacio titulo="No hay proveedores que coincidan" />
      ) : (
        <ul className="grid gap-2">
          {filas.map((p) => (
            <li key={p.id}>
              {editando === p.id ? (
                <FormProveedor proveedor={p} existentes={proveedores.data ?? []} cerrar={() => setEditando(null)} listo={(t) => listo(t)} />
              ) : (
                <div className="tarjeta flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-3">
                  <span className="grid min-w-0 gap-0.5">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">
                      {p.nombre}
                      <Pill>{nombreTipoProveedor(p.tipo)}</Pill>
                      {!p.activo && <Pill tipo="error">Desactivado</Pill>}
                    </span>
                    <span className="text-sm text-tenue">
                      {[p.nit && `NIT ${p.nit}`, p.nrc && `NRC ${p.nrc}`, p.contacto, p.telefono, p.correo].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
                    </span>
                  </span>
                  {puedeEditar && <button className="boton" onClick={() => { setAviso(null); setEditando(p.id); }}>Editar</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FormProveedor({ proveedor, existentes, cerrar, listo }: {
  proveedor?: Proveedor; existentes: Proveedor[]; cerrar: () => void; listo: (texto: string) => void;
}) {
  const qc = useQueryClient();
  const [nombre, setNombre] = useState(proveedor?.nombre ?? '');
  const [tipo, setTipo] = useState<TipoProveedor>(proveedor?.tipo ?? 'empresa');
  const [nit, setNit] = useState(proveedor?.nit ?? '');
  const [nrc, setNrc] = useState(proveedor?.nrc ?? '');
  const [contacto, setContacto] = useState(proveedor?.contacto ?? '');
  const [telefono, setTelefono] = useState(proveedor?.telefono ?? '');
  const [correo, setCorreo] = useState(proveedor?.correo ?? '');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const pre = proveedor ? `prov-${proveedor.id.slice(0, 8)}` : 'prov-nuevo';

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setError('Escribe el nombre del proveedor.');
    const repetido = existentes.find((p) => p.id !== proveedor?.id && p.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
    if (repetido) return setError(`Ya existe «${repetido.nombre}»${repetido.activo ? '' : ' (desactivado: actívalo en vez de crear otro)'}.`);
    setError(null);
    setGuardando(true);
    const datos = { nombre: nombre.trim(), tipo, nit, nrc, contacto, telefono, correo };
    const { error: err } = proveedor
      ? await supabase.from('proveedores').update(datos).eq('id', proveedor.id).select('id').single()
      : await supabase.from('proveedores').insert(datos);
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarCatalogo(qc);
    listo(proveedor ? 'Cambios guardados.' : 'Proveedor agregado.');
  }

  async function cambiarActivo(activo: boolean) {
    setGuardando(true);
    const { error: err } = await supabase.from('proveedores').update({ activo }).eq('id', proveedor!.id).select('id').single();
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarCatalogo(qc);
    listo(activo ? `«${proveedor!.nombre}» activado.` : `«${proveedor!.nombre}» desactivado: ya no aparece en los formularios, pero su historial se conserva.`);
  }

  return (
    <form className="tarjeta grid gap-3 border-tinta p-4" onSubmit={guardar}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold">{proveedor ? `Editar ${proveedor.nombre}` : 'Nuevo proveedor'}</h2>
        <button type="button" className="text-sm text-tenue hover:text-tinta" onClick={cerrar}>Cerrar</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
        <label className="grid gap-1">
          <span className="etiqueta">Nombre</span>
          <input id={`${pre}-nombre`} className="campo" required autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Tipo</span>
          <select id={`${pre}-tipo`} className="campo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoProveedor)}>
            {TIPOS_PROVEEDOR.map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="etiqueta">NIT (opcional)</span>
          <input id={`${pre}-nit`} className="campo" autoComplete="off" value={nit} onChange={(e) => setNit(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">NRC (opcional)</span>
          <input id={`${pre}-nrc`} className="campo" autoComplete="off" value={nrc} onChange={(e) => setNrc(e.target.value)} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1">
          <span className="etiqueta">Contacto (opcional)</span>
          <input id={`${pre}-contacto`} className="campo" autoComplete="off" value={contacto} onChange={(e) => setContacto(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Teléfono (opcional)</span>
          <input id={`${pre}-telefono`} className="campo" type="tel" inputMode="tel" autoComplete="off" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Correo (opcional)</span>
          <input id={`${pre}-correo`} className="campo" type="email" inputMode="email" autoComplete="off" value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </label>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap items-center gap-2">
        <button className="boton-principal" type="submit" disabled={guardando}>{guardando ? 'Guardando…' : proveedor ? 'Guardar cambios' : 'Agregar proveedor'}</button>
        <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
        {proveedor && (
          <button type="button" className="boton ml-auto" disabled={guardando} onClick={() => void cambiarActivo(!proveedor.activo)}>{proveedor.activo ? 'Desactivar' : 'Activar'}</button>
        )}
      </div>
    </form>
  );
}
