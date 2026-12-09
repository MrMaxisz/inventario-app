import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { hoySV } from '../lib/formato';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { traerTodo } from '../reportes/comun';

export const TIPOS_DOCUMENTO = {
  planilla: 'Planilla', plano: 'Plano', contrato: 'Contrato', acta: 'Acta', otro: 'Otro',
} as const;

export const MIME_DOCUMENTO: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};
const MAX_BYTES = 10 * 1024 * 1024;
const bucket = supabase.storage.from('expediente');

export function validarArchivo(archivo: File) {
  const extension = archivo.name.match(/\.([^.]+)$/)?.[1]?.toLowerCase() ?? '';
  const mime = Object.hasOwn(MIME_DOCUMENTO, extension) ? MIME_DOCUMENTO[extension] : undefined;
  if (!mime) {
    throw new Error('Elige un PDF, Excel (XLSX, XLS o CSV), Word (DOCX) o una imagen JPG, PNG o WEBP.');
  }
  if (archivo.size > MAX_BYTES) throw new Error('El archivo supera el límite de 10 MB.');
  if (archivo.size === 0) throw new Error('El archivo está vacío. Elige otro.');
  return { extension, mime };
}

export async function subirArchivoExpediente(proyecto: string, archivo: File) {
  const { extension, mime } = validarArchivo(archivo);
  const ruta = proyecto + '/' + hoySV().slice(0, 4) + '/' + crypto.randomUUID() + '.' + extension;
  const contenido = archivo.slice(0, archivo.size, mime);
  const { error } = await bucket.upload(ruta, contenido, { contentType: mime, upsert: false });
  if (error) throw error;
  return ruta;
}

export async function descargarDocumento(ruta: string, nombre: string) {
  const { data, error } = await bucket.createSignedUrl(ruta, 60, { download: nombre });
  if (error) throw error;
  const enlace = document.createElement('a');
  enlace.href = data.signedUrl;
  enlace.download = nombre;
  enlace.click();
}

export function useDocumentos(proyecto: string, limite?: number) {
  const clave = ['expediente', proyecto];
  useCambiosEnVivo(proyecto, ['documentos_proyecto'], [clave]);
  const consulta = () => supabase.from('documentos_proyecto')
    .select('id, tipo, nombre, archivo_nombre, ruta, tamano_bytes, periodo, notas, subido_por, subido_en, frente:frentes(nombre), autor:perfiles!documentos_proyecto_subido_por_fkey(nombre)')
    .eq('proyecto_id', proyecto).order('subido_en', { ascending: false }).order('id');
  return useQuery({
    queryKey: [...clave, limite ?? 'todos'],
    // Al quitarlo, la fila deja de pasar RLS y otro cliente puede perder ese evento.
    refetchInterval: 30_000,
    queryFn: async () => {
      if (!limite) return traerTodo((desde, hasta) => consulta().range(desde, hasta));
      const { data, error } = await consulta().limit(limite);
      if (error) throw error;
      return data;
    },
  });
}

export type Documento = NonNullable<ReturnType<typeof useDocumentos>['data']>[number];
