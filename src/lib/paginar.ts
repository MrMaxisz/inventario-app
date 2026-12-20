/**
 * Trae todas las filas de una consulta, de 1000 en 1000
 * (la API de Supabase devuelve como máximo 1000 por petición).
 * La consulta debe tener un orden estable (por ejemplo, terminar en `.order('id')`).
 */
export async function traerTodo<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const todas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await pedir(desde, desde + 999);
    if (error) throw error;
    todas.push(...(data ?? []));
    if (!data || data.length < 1000) return todas;
  }
}
