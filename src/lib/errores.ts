// Convierte los errores de Supabase en mensajes claros en español.
// Las funciones de la base ya devuelven mensajes en español (códigos P0001 y 42501);
// aquí se traducen los casos técnicos que quedan.

const RESTRICCIONES: Record<string, string> = {
  salida_completa: 'Indica quién retira (o devuelve) y para qué.',
  motivo_obligatorio: 'Escribe el motivo.',
  entrada_completa: 'Faltan el proveedor, el número de documento o la foto.',
  saldo_no_negativo: 'No hay existencia suficiente.',
  compra_con_proveedor: 'Indica dónde se hizo la compra.',
  prestamo_con_responsable: 'Indica a quién se le presta la herramienta.',
  aprobar_solo_compras: 'Solo el rol Compras puede aprobar requisiciones.',
  ajustes_solo_bodega: 'Solo el supervisor general, el jefe de bodega, el bodeguero, el residente, el residente suplente o el supervisor pueden hacer ajustes.',
  lectura_sin_compras: 'El rol Solo lectura no registra compras urgentes.',
};

// Mensajes de Supabase Auth (vienen en inglés).
const MENSAJES_AUTH: [string, string][] = [
  ['Invalid login credentials', 'Correo o contraseña incorrectos.'],
  ['Email logins are disabled', 'El ingreso con correo está desactivado. Avisa al administrador.'],
  ['Signups not allowed', 'No hay registro abierto. Pídele acceso al administrador.'],
  ['User is banned', 'Tu usuario está desactivado. Avisa al administrador.'],
  ['Invalid TOTP code', 'El código no es correcto. Revisa la app autenticadora.'],
  ['Email rate limit exceeded', 'Se enviaron demasiados correos. Espera un rato e inténtalo de nuevo.'],
  ['For security purposes', 'Por seguridad, espera unos segundos antes de volver a intentarlo.'],
  ['Password should be', 'La contraseña es muy corta o muy simple.'],
  ['New password should be different', 'La nueva contraseña debe ser distinta de la anterior.'],
  ['AAL2 session is required', 'Escribe primero el código de tu app autenticadora (verificación en dos pasos).'],
];

// Mensajes de Supabase Storage (fotos de comprobantes).
const MENSAJES_STORAGE: [string, string][] = [
  ['Object not found', 'el archivo no se encontró en el almacenamiento.'],
  ['The resource already exists', 'ya existe una foto con ese nombre. Inténtalo de nuevo.'],
  ['Payload too large', 'la foto pesa demasiado (máximo 1 MB).'],
  ['exceeded the maximum allowed size', 'la foto pesa demasiado (máximo 1 MB).'],
  ['mime type', 'el archivo debe ser una foto JPG, PNG o WebP.'],
  ['new row violates row-level security policy', 'no tienes permiso para subir fotos en este proyecto.'],
];

type ErrorConCodigo ={ code?: string; message?: string; details?: string | null };

export function mensajeDeError(error: unknown): string {
  if (!error) return 'Ocurrió un error inesperado.';
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'Sin conexión: no se pudo guardar. Revisa tu internet e inténtalo de nuevo.';
  }
  const e = error as ErrorConCodigo;
  const texto = e.message ?? String(error);

  if (e.code === 'P0001' || e.code === '42501') {
    if (texto.includes('row-level security') || texto.startsWith('permission denied')) {
      return 'No tienes permiso para hacer esto en este proyecto.';
    }
    // En la base el rol se sigue llamando «gerente»; en la app es «Supervisor general».
    return texto.replace(/\bgerente\b/g, 'supervisor general');
  }
  if (e.code === '23514') {
    const nombre = Object.keys(RESTRICCIONES).find((r) => texto.includes(r));
    return nombre ? RESTRICCIONES[nombre]! : 'Algún dato no cumple las reglas. Revísalos.';
  }
  if (e.code === '23505') {
    if (texto.includes('cotizaciones_proveedor_unico')) {
      return 'Ya hay una cotización de este proveedor para la requisición. Edita la que ya guardaste.';
    }
    return 'Ya existe un registro con ese código o número.';
  }
  if (e.code === 'PGRST301' || texto.includes('JWT expired')) return 'Tu sesión venció. Vuelve a ingresar.';
  const auth = MENSAJES_AUTH.find(([clave]) => texto.includes(clave));
  if (auth) return auth[1];
  const storage = MENSAJES_STORAGE.find(([clave]) => texto.includes(clave));
  if (storage) return storage[1].charAt(0).toUpperCase() + storage[1].slice(1);
  if (texto.includes('Failed to fetch') || texto.includes('NetworkError')) {
    return 'No se pudo conectar con el servidor. Revisa tu internet.';
  }
  return texto;
}
