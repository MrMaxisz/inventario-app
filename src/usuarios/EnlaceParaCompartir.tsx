import { useState } from 'react';

/**
 * Enlace de invitación o para cambiar la contraseña, para mandarlo por WhatsApp,
 * Teams u otro medio cuando el correo no llega. Da acceso a la cuenta: solo a esa persona.
 */
export function EnlaceParaCompartir({ enlace, nombre, tipo }: { enlace: string; nombre: string; tipo: 'invitacion' | 'restablecer' }) {
  const [copiado, setCopiado] = useState(false);
  const primerNombre = nombre.trim().split(/\s+/)[0] ?? '';
  const mensaje = tipo === 'invitacion'
    ? `Hola ${primerNombre}, te invito al inventario de obras. Abre este enlace para crear tu contraseña (vence en 24 horas): ${enlace}`
    : `Hola ${primerNombre}, abre este enlace para crear una contraseña nueva del inventario (vence en 24 horas): ${enlace}`;
  const puedeCompartir = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensaje);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      // Sin permiso de portapapeles: se selecciona el texto para copiarlo a mano.
      (document.getElementById('enlace-compartir') as HTMLTextAreaElement | null)?.select();
    }
  }

  return (
    <div className="grid gap-2 rounded-md border border-linea bg-suave p-3">
      <p className="text-sm font-semibold">{tipo === 'invitacion' ? 'Enlace de invitación' : 'Enlace para cambiar la contraseña'} de {nombre}</p>
      <textarea id="enlace-compartir" className="campo min-h-24 font-mono text-xs" readOnly value={mensaje} onFocus={(e) => e.currentTarget.select()} aria-label="Mensaje con el enlace" />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="boton-principal" onClick={() => void copiar()}>{copiado ? '✓ Copiado' : 'Copiar mensaje'}</button>
        <a className="boton" href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer">WhatsApp</a>
        {puedeCompartir && <button type="button" className="boton" onClick={() => void navigator.share({ text: mensaje }).catch(() => undefined)}>Compartir…</button>}
      </div>
      <p className="text-xs text-tenue">Mándaselo solo a {primerNombre || 'esa persona'}, no a un grupo: quien lo abra entra a su cuenta. Sirve una sola vez y vence en 24 horas; si vence, genera otro aquí.</p>
    </div>
  );
}
