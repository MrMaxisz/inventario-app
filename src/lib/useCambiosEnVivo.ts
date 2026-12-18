import { useEffect, useId } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { supabase } from './supabase';

type TablaEnVivo = 'frentes' | 'frente_montos' | 'saldos' | 'movimientos' | 'requisiciones' | 'cotizaciones' | 'cotizacion_lineas' | 'compras_urgentes' | 'herramientas' | 'solicitudes_herramienta' | 'proyecto_miembros' | 'recolecciones' | 'entrada_diferencias' | 'revisiones_entrada' | 'documentos_proyecto' | 'imprevistos' | 'minimos_proyecto' | 'conteos' | 'conteo_lineas';

/**
 * Escucha cambios de las tablas indicadas en un proyecto y refresca las consultas.
 * Realtime respeta RLS: cada usuario recibe solo avisos de sus proyectos.
 */
export function useCambiosEnVivo(proyectoId: string | undefined, tablas: TablaEnVivo[], claves: QueryKey[]) {
  const queryClient = useQueryClient();
  // Nombre único por suscripción: dos pantallas pueden escuchar la misma tabla a la vez.
  const unico = useId();
  const firmaTablas = tablas.join(',');
  const firmaClaves = JSON.stringify(claves);

  useEffect(() => {
    if (!proyectoId) return;
    const canal = supabase.channel(`proyecto-${proyectoId}-${firmaTablas}-${unico}`);
    for (const tabla of firmaTablas.split(',')) {
      canal.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: tabla, filter: `proyecto_id=eq.${proyectoId}` },
        () => {
          for (const clave of JSON.parse(firmaClaves) as QueryKey[]) {
            void queryClient.invalidateQueries({ queryKey: clave });
          }
        },
      );
    }
    canal.subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, [proyectoId, firmaTablas, firmaClaves, queryClient, unico]);
}
