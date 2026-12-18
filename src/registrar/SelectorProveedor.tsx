import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase, type Enums } from '../lib/supabase';
import { useProveedores } from '../lib/catalogo';
import { mensajeDeError } from '../lib/errores';

const NUEVO = '__nuevo__';

const TIPOS: { valor: Enums['tipo_proveedor']; nombre: string }[] = [
  { valor: 'empresa', nombre: 'Empresa / distribuidor' },
  { valor: 'ferreteria', nombre: 'Ferretería' },
  { valor: 'persona', nombre: 'Persona' },
];

type Props = {
  valor: string;
  cambiar: (id: string) => void;
  deshabilitado?: boolean;
  /** Si viene fijado por la requisición, no se puede cambiar. */
  bloqueado?: boolean;
  nombreActual?: string;
  mensajeBloqueado?: string;
};

/** Lista de proveedores con opción de agregar uno nuevo sin salir del formulario. */
export function SelectorProveedor({ valor, cambiar, deshabilitado, bloqueado, nombreActual, mensajeBloqueado }: Props) {
  const id = useId();
  const proveedores = useProveedores();
  const queryClient = useQueryClient();
  const [creando, setCreando] = useState(false);
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<Enums['tipo_proveedor']>('empresa');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function crear() {
    const limpio = nombre.trim();
    if (!limpio) {
      setError('Escribe el nombre del proveedor.');
      return;
    }
    const repetido = proveedores.data?.find((p) => p.nombre.toLowerCase() === limpio.toLowerCase());
    if (repetido) {
      cambiar(repetido.id);
      setCreando(false);
      return;
    }
    setGuardando(true);
    setError(null);
    const { data, error: e } = await supabase.from('proveedores').insert({ nombre: limpio, tipo }).select('id').single();
    setGuardando(false);
    if (e) {
      setError(mensajeDeError(e));
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ['catalogo', 'proveedores'] });
    cambiar(data.id);
    setCreando(false);
    setNombre('');
  }

  return (
    <div className="grid gap-1">
      <label className="etiqueta" htmlFor={id}>Proveedor</label>
      <select
        id={id}
        className="campo"
        value={creando ? NUEVO : valor}
        disabled={deshabilitado || bloqueado || proveedores.isPending}
        onChange={(e) => {
          if (e.target.value === NUEVO) {
            setCreando(true);
          } else {
            setCreando(false);
            cambiar(e.target.value);
          }
        }}
      >
        <option value="">{proveedores.isPending ? 'Cargando…' : 'Elige el proveedor'}</option>
        {nombreActual && valor && !proveedores.data?.some((p) => p.id === valor) && <option value={valor}>{nombreActual}</option>}
        {proveedores.data?.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        <option value={NUEVO}>＋ Agregar proveedor nuevo…</option>
      </select>
      {bloqueado && <p className="text-xs text-tenue">{mensajeBloqueado ?? 'Viene de la orden de compra.'}</p>}
      {creando && (
        <div className="grid gap-2 rounded-md border border-linea bg-suave p-3">
          <label className="grid gap-1">
            <span className="etiqueta">Nombre del proveedor nuevo</span>
            <input className="campo" value={nombre} autoFocus onChange={(e) => setNombre(e.target.value)} disabled={guardando} />
          </label>
          <label className="grid gap-1">
            <span className="etiqueta">Tipo</span>
            <select className="campo" value={tipo} onChange={(e) => setTipo(e.target.value as Enums['tipo_proveedor'])} disabled={guardando}>
              {TIPOS.map((t) => <option key={t.valor} value={t.valor}>{t.nombre}</option>)}
            </select>
          </label>
          {error && <p role="alert" className="text-xs font-medium text-error">{error}</p>}
          <div className="flex gap-2">
            <button type="button" className="boton" onClick={() => void crear()} disabled={guardando}>{guardando ? 'Guardando…' : 'Agregar'}</button>
            <button type="button" className="boton border-linea" onClick={() => setCreando(false)} disabled={guardando}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}
