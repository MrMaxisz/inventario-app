import { useCallback, useState } from 'react';

/** Cabecera que lee la base (interno.movimiento_clave_envio) para no registrar dos veces el mismo envío. */
export const CABECERA_CLAVE_ENVIO = 'x-clave-envio';

function nuevaClave(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // Respaldo para contextos donde randomUUID no existe: UUID v4 con getRandomValues.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Una clave por formulario. Si el mismo envío llega dos veces (doble toque, o
 * reintento después de un corte cuando el primero sí se guardó), la base rechaza
 * el segundo y dice el número del movimiento ya guardado. Tras un envío exitoso
 * que deja el formulario abierto, llama a `renovar`.
 */
export function useClaveEnvio() {
  const [clave, setClave] = useState(nuevaClave);
  const renovar = useCallback(() => setClave(nuevaClave()), []);
  return { clave, renovar };
}
