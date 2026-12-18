import { useEffect, useId, useState } from 'react';
import { comprimirFoto } from '../lib/fotos';
import { mensajeDeError } from '../lib/errores';

export type FotoLista = { blob: Blob; nombre: string };

type Props = {
  etiqueta: string;
  foto: FotoLista | null;
  cambiar: (foto: FotoLista | null) => void;
  deshabilitado?: boolean;
  alProcesar?: (procesando: boolean) => void;
};

/**
 * Foto de un comprobante. Usa el selector estándar del teléfono
 * (cámara o galería) y comprime al momento, antes de guardar.
 */
export function CampoFoto({ etiqueta, foto, cambiar, deshabilitado, alProcesar }: Props) {
  const id = useId();
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [vista, setVista] = useState<string | null>(null);

  useEffect(() => {
    if (!foto) {
      setVista(null);
      return;
    }
    const url = URL.createObjectURL(foto.blob);
    setVista(url);
    return () => URL.revokeObjectURL(url);
  }, [foto]);

  async function elegir(archivo: File | undefined) {
    if (!archivo) return;
    setError(null);
    setProcesando(true);
    alProcesar?.(true);
    try {
      cambiar({ blob: await comprimirFoto(archivo), nombre: archivo.name });
    } catch (e) {
      cambiar(null);
      setError(mensajeDeError(e));
    } finally {
      setProcesando(false);
      alProcesar?.(false);
    }
  }

  return (
    <div className="grid gap-1.5">
      <span className="etiqueta">{etiqueta}</span>
      <label
        htmlFor={id}
        className={`grid min-h-32 cursor-pointer place-items-center overflow-hidden rounded-lg border-2 border-dashed text-center text-sm ${
          foto ? 'border-linea bg-superficie' : 'border-linea bg-suave text-tenue hover:border-tinta'
        } ${deshabilitado ? 'pointer-events-none opacity-60' : ''}`}
      >
        {procesando ? (
          <span className="p-6">Comprimiendo foto…</span>
        ) : vista ? (
          <img src={vista} alt="Vista previa del comprobante" className="max-h-72 w-full object-contain" />
        ) : (
          <span className="grid gap-1 p-6">
            <span aria-hidden="true" className="text-2xl">📷</span>
            <span className="font-medium text-tinta">Tomar o elegir foto</span>
            <span>Se comprime en tu teléfono antes de subirla.</span>
          </span>
        )}
      </label>
      <input
        id={id}
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={deshabilitado || procesando}
        onChange={(e) => {
          void elegir(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {foto && !procesando && (
        <p className="flex items-center justify-between gap-3 text-xs text-tenue">
          <span>Lista para subir · {Math.round(foto.blob.size / 1024)} KB</span>
          <label htmlFor={id} className="cursor-pointer font-semibold text-tinta underline">Cambiar foto</label>
        </p>
      )}
      {error && <p role="alert" className="text-xs font-medium text-error">{error}</p>}
    </div>
  );
}
