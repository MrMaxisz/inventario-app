import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useSesion } from '../auth/sesion';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { urlQr, useDestinos } from './api';
import { Qr } from './Qr';

/** Hoja de etiquetas para imprimir (cortar y pegar en cada herramienta). */
export function Etiquetas() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const ids = (params.get('ids') ?? '').split(',').filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  const consulta = useQuery({
    queryKey: ['herramientas', 'etiquetas', ids.join(',')],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from('v_herramientas').select('id, codigo, nombre, marca, serie').in('id', ids).order('codigo');
      if (error) throw error;
      return data;
    },
  });

  return (
    <main className="mx-auto grid max-w-5xl gap-4 p-4 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <button type="button" className="text-sm text-tenue hover:text-tinta" onClick={() => navigate(-1)}>← Volver</button>
          <h1 className="text-2xl font-bold">Etiquetas QR</h1>
          <p className="text-sm text-tenue">Imprime en papel adhesivo o en hoja normal y pega cada etiqueta en su herramienta. El QR abre la ficha con la cámara del celular.</p>
        </div>
        {consulta.data && consulta.data.length > 0 && <button type="button" className="boton-principal" onClick={() => window.print()}>Imprimir {consulta.data.length} {consulta.data.length === 1 ? 'etiqueta' : 'etiquetas'}</button>}
      </div>

      {ids.length === 0 ? <Vacio titulo="No hay herramientas elegidas" /> : consulta.isPending ? <Cargando /> : consulta.isError ? <ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} /> : consulta.data.length === 0 ? (
        <Vacio titulo="No se encontraron las herramientas">Puede que estén en un proyecto al que no tienes acceso.</Vacio>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 print:grid-cols-3 print:gap-2">
          {consulta.data.map((h) => (
            <li key={h.id} className="flex break-inside-avoid items-center gap-2 rounded-md border border-dashed border-tinta bg-white p-2 text-black">
              <Qr texto={urlQr(h.codigo)} className="h-20 w-20 shrink-0" titulo={`Código QR de ${h.codigo}`} />
              <span className="grid min-w-0 gap-0.5">
                <span className="font-mono text-base font-bold leading-tight">{h.codigo}</span>
                <span className="text-xs leading-tight">{h.nombre}</span>
                {(h.marca || h.serie) && <span className="text-[10px] leading-tight">{[h.marca, h.serie && `S/N ${h.serie}`].filter(Boolean).join(' · ')}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

/** Lo que abre el QR (/h/HER-0001): busca la herramienta y lleva a su ficha dentro del proyecto. */
export function AbrirHerramienta() {
  const { codigo = '' } = useParams();
  const { perfil } = useSesion();
  const destinos = useDestinos(!!perfil?.es_admin);
  const consulta = useQuery({
    queryKey: ['herramientas', 'codigo', codigo],
    queryFn: async () => {
      const { data, error } = await supabase.from('herramientas').select('id, proyecto_id').eq('codigo', codigo.trim().toUpperCase()).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (consulta.isPending || (consulta.data?.proyecto_id === null && destinos.isPending)) return <Cargando pantallaCompleta />;
  if (consulta.isError) return <main className="p-6"><ErrorDeCarga error={consulta.error} reintentar={() => void consulta.refetch()} /></main>;
  const h = consulta.data;
  const proyecto = h?.proyecto_id ?? destinos.data?.[0]?.id;
  if (h && proyecto) return <Navigate to={`/p/${proyecto}/herramientas/${h.id}`} replace />;
  return (
    <main className="mx-auto grid max-w-md gap-4 p-6">
      <h1 className="text-xl font-semibold">Herramienta {codigo}</h1>
      <Aviso>{h ? 'Está en la bodega de la empresa y no tienes un proyecto desde donde abrirla.' : 'No existe o está en un proyecto al que no tienes acceso.'}</Aviso>
      <Link to="/" className="boton">Ir a mis proyectos</Link>
    </main>
  );
}
