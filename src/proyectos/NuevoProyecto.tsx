import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { Aviso } from '../ui/Estados';

/** Formulario del administrador para crear un proyecto. Después lleva a «Equipo» para asignar personas. */
export function NuevoProyecto({ cerrar }: { cerrar: () => void }) {
  const navegar = useNavigate();
  const queryClient = useQueryClient();
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [cliente, setCliente] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [inicio, setInicio] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function crear(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setGuardando(true);
    const cod = codigo.trim().toUpperCase();
    // Sin «.select()»: la regla de lectura no ve la fila nueva dentro del mismo insert.
    // El código es único, así que después se busca por él.
    const { error: err } = await supabase.from('proyectos').insert({
      codigo: cod,
      nombre: nombre.trim(),
      cliente: cliente.trim() || null,
      ubicacion: ubicacion.trim() || null,
      fecha_inicio: inicio || null,
    });
    if (err) {
      setGuardando(false);
      setError(err.code === '23505' ? 'Ya existe un proyecto con ese código.' : mensajeDeError(err));
      return;
    }
    const { data } = await supabase.from('proyectos').select('id').eq('codigo', cod).maybeSingle();
    setGuardando(false);
    await queryClient.invalidateQueries({ queryKey: ['mis-proyectos'] });
    if (data) navegar(`/p/${data.id}/equipo`);
    else cerrar();
  }

  return (
    <form className="tarjeta grid gap-4 p-5" onSubmit={crear} aria-labelledby="titulo-nuevo-proyecto">
      <div className="grid gap-1">
        <h2 id="titulo-nuevo-proyecto" className="text-lg font-semibold">Nuevo proyecto</h2>
        <p className="text-sm text-tenue">Después de crearlo, asigna a las personas en «Equipo».</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="etiqueta">Código</span>
          <input id="proyecto-codigo" className="campo font-mono uppercase" required maxLength={20} autoFocus value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Ej.: OBRA-01" />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Nombre</span>
          <input id="proyecto-nombre" className="campo" required value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Cliente (opcional)</span>
          <input id="proyecto-cliente" className="campo" value={cliente} onChange={(e) => setCliente(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Ubicación (opcional)</span>
          <input id="proyecto-ubicacion" className="campo" value={ubicacion} onChange={(e) => setUbicacion(e.target.value)} />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Fecha de inicio (opcional)</span>
          <input id="proyecto-inicio" className="campo" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </label>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="boton-principal" disabled={guardando}>{guardando ? 'Creando…' : 'Crear proyecto'}</button>
        <button type="button" className="boton" onClick={cerrar} disabled={guardando}>Cancelar</button>
      </div>
    </form>
  );
}
