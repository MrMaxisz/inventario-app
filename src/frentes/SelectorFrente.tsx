import type { Frente } from './api';

type Props = {
  frentes: Frente[];
  valor: string;
  cambiar: (valor: string) => void;
  deshabilitado?: boolean;
};

export function SelectorFrente({ frentes, valor, cambiar, deshabilitado }: Props) {
  const elegido = frentes.find((f) => f.id === valor);
  return (
    <label className="grid gap-1">
      <span className="etiqueta">Nivel o frente (opcional)</span>
      <select className="campo" value={valor} onChange={(e) => cambiar(e.target.value)} disabled={deshabilitado}>
        <option value="">Sin frente</option>
        {valor && !elegido?.activo && (
          <option value={valor} disabled>{elegido ? `${elegido.nombre} (inactivo)` : 'Frente guardado'}</option>
        )}
        {frentes.filter((f) => f.activo).map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
      </select>
    </label>
  );
}
