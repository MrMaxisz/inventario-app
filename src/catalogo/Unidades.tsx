import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { TIPOS_UNIDAD, refrescarCatalogo, useUnidades, type TipoUnidad, type Unidad } from './api';

const nombreTipo = (t: string) => TIPOS_UNIDAD.find((x) => x.valor === t)?.nombre.replace(/ \(.*\)/, '') ?? t;

/** Lista de unidades (m, rollo, caja). Solo el administrador agrega o renombra; el código no cambia. */
export function Unidades({ puedeEditar }: { puedeEditar: boolean }) {
  const unidades = useUnidades();
  const [editando, setEditando] = useState<string | 'nueva' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  function listo(texto: string) {
    setEditando(null);
    setAviso(texto);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-tenue">
          Las unidades en las que se cuentan y compran los materiales. {puedeEditar ? 'El código no se cambia después de crearla, porque lo usan los movimientos.' : 'Solo el administrador las agrega o cambia.'}
        </p>
        {puedeEditar && editando !== 'nueva' && <button className="boton-principal" onClick={() => { setAviso(null); setEditando('nueva'); }}>＋ Nueva unidad</button>}
      </div>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {editando === 'nueva' && <FormUnidad existentes={unidades.data ?? []} cerrar={() => setEditando(null)} listo={listo} />}

      {unidades.isPending ? <Cargando /> : unidades.isError ? <ErrorDeCarga error={unidades.error} reintentar={() => void unidades.refetch()} /> : unidades.data.length === 0 ? (
        <Vacio titulo="Todavía no hay unidades" />
      ) : (
        <ul className="tarjeta divide-y divide-linea">
          {unidades.data.map((u) => (
            <li key={u.codigo}>
              {editando === u.codigo ? (
                <div className="p-2"><FormUnidad unidad={u} existentes={unidades.data} cerrar={() => setEditando(null)} listo={listo} /></div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5">
                  <span className="grid min-w-0">
                    <span className="font-semibold">{u.nombre} <span className="font-mono text-sm font-normal text-tenue">({u.codigo})</span></span>
                    <span className="text-sm text-tenue">{nombreTipo(u.tipo)}</span>
                  </span>
                  {puedeEditar && <button className="text-sm text-tenue underline hover:text-tinta" onClick={() => { setAviso(null); setEditando(u.codigo); }}>Editar</button>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FormUnidad({ unidad, existentes, cerrar, listo }: { unidad?: Unidad; existentes: Unidad[]; cerrar: () => void; listo: (texto: string) => void }) {
  const qc = useQueryClient();
  const [codigo, setCodigo] = useState(unidad?.codigo ?? '');
  const [nombre, setNombre] = useState(unidad?.nombre ?? '');
  const [tipo, setTipo] = useState<TipoUnidad>(unidad?.tipo ?? 'conteo');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const pre = unidad ? `unidad-${unidad.codigo}` : 'unidad-nueva';

  async function guardar(e: FormEvent) {
    e.preventDefault();
    const cod = codigo.trim().toLowerCase();
    if (!unidad && (!cod || cod.length > 20 || /\s/.test(cod))) return setError('El código es corto y sin espacios. Ej.: kg, gal, bolsa.');
    if (!unidad && existentes.some((u) => u.codigo === cod)) return setError(`Ya existe la unidad «${cod}».`);
    if (!nombre.trim()) return setError('Escribe el nombre de la unidad.');
    setError(null);
    setGuardando(true);
    const { error: err } = unidad
      ? await supabase.from('unidades').update({ nombre: nombre.trim(), tipo }).eq('codigo', unidad.codigo).select('codigo').single()
      : await supabase.from('unidades').insert({ codigo: cod, nombre: nombre.trim(), tipo });
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarCatalogo(qc);
    listo(unidad ? 'Unidad actualizada.' : `Unidad «${cod}» agregada.`);
  }

  return (
    <form className="tarjeta grid gap-3 border-tinta p-4" onSubmit={guardar}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1">
          <span className="etiqueta">Código</span>
          <input id={`${pre}-codigo`} className="campo font-mono" autoComplete="off" value={codigo} disabled={!!unidad} onChange={(e) => setCodigo(e.target.value)} placeholder="Ej.: kg" />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Nombre</span>
          <input id={`${pre}-nombre`} className="campo" autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: kilogramo" />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Tipo</span>
          <select id={`${pre}-tipo`} className="campo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoUnidad)}>
            {TIPOS_UNIDAD.map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
          </select>
        </label>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex gap-2">
        <button className="boton-principal" type="submit" disabled={guardando}>{guardando ? 'Guardando…' : unidad ? 'Guardar' : 'Agregar unidad'}</button>
        <button type="button" className="boton" onClick={cerrar}>Cancelar</button>
      </div>
    </form>
  );
}
