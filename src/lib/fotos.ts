// Fotos de comprobantes: se comprimen en el teléfono y se suben a la carpeta
// privada del proyecto antes de llamar a la función de la base.
import { supabase } from './supabase';

const BUCKET = 'comprobantes';
const LADO_MAXIMO = 1600; // px: la factura se sigue leyendo bien
const PESO_OBJETIVO = 180 * 1024; // ~150-180 KB
const PESO_MAXIMO = 1024 * 1024; // límite del bucket (1 MB)

function cargarImagen(archivo: Blob): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolver(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rechazar(new Error('No se pudo leer la imagen. Prueba con otra foto (JPG o PNG).'));
    };
    img.src = url;
  });
}

function aJpeg(canvas: HTMLCanvasElement, calidad: number): Promise<Blob> {
  return new Promise((resolver, rechazar) => {
    canvas.toBlob((b) => (b ? resolver(b) : rechazar(new Error('No se pudo comprimir la foto.'))), 'image/jpeg', calidad);
  });
}

/**
 * Reduce la foto a JPEG de ~150 KB. El navegador ya respeta la orientación de la
 * cámara (EXIF) al dibujar la imagen, así que la factura no sale de lado.
 */
export async function comprimirFoto(archivo: File): Promise<Blob> {
  if (!archivo.type.startsWith('image/')) throw new Error('El archivo debe ser una foto.');
  const img = await cargarImagen(archivo);
  let lado = LADO_MAXIMO;
  let calidad = 0.72;
  for (let intento = 0; intento < 6; intento++) {
    const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * escala);
    canvas.height = Math.round(img.naturalHeight * escala);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Este navegador no puede comprimir fotos.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await aJpeg(canvas, calidad);
    if (blob.size <= PESO_OBJETIVO || (intento === 5 && blob.size <= PESO_MAXIMO)) return blob;
    calidad = Math.max(0.45, calidad - 0.1);
    lado = Math.round(lado * 0.85);
  }
  throw new Error('La foto es demasiado pesada. Toma otra con menos detalle.');
}

/** Sube la foto al bucket privado, en la carpeta del proyecto. */
export async function subirComprobante(proyectoId: string, foto: Blob, carpeta?: 'recolecciones'): Promise<string> {
  const prefijo = carpeta ? `${proyectoId}/${carpeta}` : proyectoId;
  const ruta = `${prefijo}/${new Date().getFullYear()}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(ruta, foto, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return ruta;
}

/** Enlace temporal (1 hora) para ver una foto privada. */
export async function urlComprobante(ruta: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(ruta, 3600);
  if (error) throw error;
  return data.signedUrl;
}
