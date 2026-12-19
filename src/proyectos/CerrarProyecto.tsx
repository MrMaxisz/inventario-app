import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtFechaHora, fmtUsd } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { SaldoFinal } from './SaldoFinal';
import { useProyecto } from './proyecto';
import { puedeArchivar } from './cierre';
import { Aviso, Cargando, ErrorDeCarga, Llave, Pill } from '../ui/Estados';


type Resumen = {
  materiales_con_existencia: number;
  herramientas_asignadas: number;
  herramientas_prestadas: number;
  compras_pendientes: number;
  entradas_sin_revisar: number;
  requisiciones_abiertas: number;
  lineas_costo_estimado: number;
  solicitudes_pendientes?: number;
};

const MAX_LINEAS = 200; // máximo por movimiento (lo exige la base)
const MOTIVO_SOBRANTE = 'Sobrante al cierre del proyecto';

function useResumen(proyectoId: string) {
  return useQuery({
    queryKey: ['proyecto', proyectoId, 'cierre'],
    queryFn: async (): Promise<Resumen> => {
      const { data, error } = await supabase.rpc('resumen_cierre', { p_proyecto: proyectoId });
      if (error) throw error;
      return data as Resumen;
    },
  });
}

function useCostos(proyectoId: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['proyecto', proyectoId, 'cierre-costos'],
    enabled: habilitado,
    queryFn: async () => {
      const { data, error } = await supabase.from('v_costos_proyecto').select('*').eq('proyecto_id', proyectoId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

function useArchivo(proyectoId: string, habilitado: boolean) {
  return useQuery({
    queryKey: ['proyecto', proyectoId, 'archivo'],
    enabled: habilitado,
    queryFn: async () => {
      const [proy, nota] = await Promise.all([
        supabase.from('proyectos').select('archivado_en, por:perfiles!proyectos_archivado_por_fkey(nombre)').eq('id', proyectoId).single(),
        // La nota solo la ven el supervisor general y el admin (bitácora); para los demás viene vacía.
        supabase.from('bitacora').select('motivo').eq('proyecto_id', proyectoId).eq('accion', 'ARCHIVAR').order('ocurrido_en', { ascending: false }).limit(1),
      ]);
      if (proy.error) throw proy.error;
      return { en: proy.data.archivado_en, por: proy.data.por?.nombre ?? null, nota: nota.data?.[0]?.motivo ?? null };
    },
  });
}

export function CerrarProyecto() {
  const proyecto = useProyecto();
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const raiz = `/p/${proyecto.id}`;
  const archivado = proyecto.estado === 'archivado';
  const resumen = useResumen(proyecto.id);
  const costos = useCostos(proyecto.id, proyecto.permisos.verCostos);
  const archivo = useArchivo(proyecto.id, archivado);
  useCambiosEnVivo(!archivado && proyecto.permisos.verCostos ? proyecto.id : undefined,
    ['imprevistos', 'movimientos', 'requisiciones', 'compras_urgentes', 'cotizaciones', 'cotizacion_lineas'], [['presupuesto', proyecto.id]]);
  useCambiosEnVivo(archivado ? undefined : proyecto.id, ['saldos', 'herramientas', 'compras_urgentes', 'movimientos'], [['proyecto', proyecto.id, 'cierre']]);

  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nota, setNota] = useState('');
  const [motivo, setMotivo] = useState('');

  async function refrescar() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['proyecto', proyecto.id] }),
      qc.invalidateQueries({ queryKey: ['inventario', proyecto.id] }),
      qc.invalidateQueries({ queryKey: ['movimientos', proyecto.id] }),
      qc.invalidateQueries({ queryKey: ['herramientas'] }),
    ]);
  }

  async function correr(clave: string, accion: () => Promise<string>) {
    setError(null);
    setAviso(null);
    setOcupado(clave);
    try {
      setAviso(await accion());
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(null);
      await refrescar();
    }
  }

  const trasladarSobrante = () => correr('sobrante', async () => {
    const { data, error: e } = await supabase.from('v_existencias').select('material_id, cantidad, unidad_base').eq('proyecto_id', proyecto.id).gt('cantidad', 0);
    if (e) throw e;
    if (!data.length) return 'No queda existencia.';
    if (!window.confirm(`Se registrará un traslado de ${data.length} ${data.length === 1 ? 'material' : 'materiales'} con todo lo que queda, hacia la bodega de la empresa. ¿Continuar?`)) return '';
    const lineas = data.map((s) => ({ material_id: s.material_id, cantidad: Number(s.cantidad), unidad: s.unidad_base }));
    for (let i = 0; i < lineas.length; i += MAX_LINEAS) {
      const { error: err } = await supabase.rpc('registrar_traslado', {
        p_proyecto: proyecto.id, p_lineas: lineas.slice(i, i + MAX_LINEAS), p_destino: 'Bodega de la empresa', p_motivo: MOTIVO_SOBRANTE,
      });
      if (err) throw err;
    }
    return `Traslado registrado: ${data.length} ${data.length === 1 ? 'material' : 'materiales'} a la bodega de la empresa.`;
  });

  const devolverHerramientas = () => correr('herramientas', async () => {
    const { data, error: e } = await supabase.from('herramientas').select('id, estado').eq('proyecto_id', proyecto.id).neq('estado', 'prestada');
    if (e) throw e;
    if (!data.length) return 'No hay herramientas para mover.';
    if (!window.confirm(`${data.length === 1 ? 'Se moverá 1 herramienta' : `Se moverán ${data.length} herramientas`} a la bodega de la empresa, con su estado actual. ¿Continuar?`)) return '';
    for (const h of data) {
      const { error: err } = await supabase.rpc('cambiar_herramienta', {
        p_herramienta: h.id, p_estado: h.estado, p_proyecto: null as unknown as string, p_motivo: `Cierre de ${proyecto.codigo}: a la bodega de la empresa`,
      });
      if (err) throw err;
    }
    return `${data.length} ${data.length === 1 ? 'herramienta movida' : 'herramientas movidas'} a la bodega de la empresa.`;
  });

  const archivar = () => correr('archivar', async () => {
    if (!window.confirm(`¿Archivar ${proyecto.codigo}? Queda solo para consulta: no admite más movimientos. Solo el administrador lo puede reabrir.`)) return '';
    const { error: e } = await supabase.rpc('archivar_proyecto', { p_proyecto: proyecto.id, p_nota: nota.trim() || undefined });
    if (e) throw e;
    return 'Proyecto archivado. Su reporte de consumo y costos sigue disponible en Reportes.';
  });

  const reabrir = () => correr('reabrir', async () => {
    if (!motivo.trim()) throw new Error('Escribe el motivo para reabrir.');
    const { error: e } = await supabase.rpc('reabrir_proyecto', { p_proyecto: proyecto.id, p_motivo: motivo.trim() });
    if (e) throw e;
    setMotivo('');
    return 'Proyecto reabierto: ya admite movimientos otra vez.';
  });

  if (resumen.isPending) return <Cargando />;
  if (resumen.isError) return <ErrorDeCarga error={resumen.error} reintentar={() => void resumen.refetch()} />;
  const r = resumen.data;
  const bodega = proyecto.estado === 'activo' && proyecto.permisos.bodega;
  const moverHerr = proyecto.estado === 'activo' && (proyecto.permisos.esAdmin || ['gerente', 'bodeguero', 'residente'].includes(proyecto.permisos.rol ?? ''));
  const bloqueos = r.materiales_con_existencia + r.herramientas_asignadas + r.compras_pendientes;
  const c = costos.data;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">{archivado ? 'Proyecto archivado' : 'Cerrar proyecto'}</h1>
        <p className="text-sm text-tenue">
          {archivado
            ? 'Solo se consulta: no admite movimientos. Su reporte de consumo y costos sigue disponible.'
            : 'Para archivar, la bodega debe quedar en cero: sin existencia, sin herramientas asignadas y sin compras urgentes pendientes. Lo exige la base de datos.'}
        </p>
      </div>

      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      {archivado && (
        <section className="tarjeta grid gap-2 p-4">
          <p><Pill>Archivado</Pill> {archivo.data?.en ? <>el {fmtFechaHora(archivo.data.en)}{archivo.data.por && <> por {archivo.data.por}</>}.</> : ''}</p>
          {archivo.data?.nota && <p className="text-sm"><span className="text-tenue">Nota de cierre:</span> {archivo.data.nota}</p>}
          <div className="flex flex-wrap gap-2">
            <Link to={`${raiz}/reportes?r=consumo`} className="boton">Ver consumo final</Link>
            {proyecto.permisos.verCostos && <Link to={`${raiz}/reportes?r=costos`} className="boton">Ver costos <Llave /></Link>}
          </div>
        </section>
      )}

      {!archivado && (
        <section className="grid gap-2" aria-label="Lista de verificación">
          <h2 className="font-semibold">Lista de verificación</h2>
          <ul className="tarjeta divide-y divide-linea">
            <Punto bloquea listo={r.materiales_con_existencia === 0}
              titulo={r.materiales_con_existencia === 0 ? 'Sin existencia en bodega' : `${r.materiales_con_existencia} ${r.materiales_con_existencia === 1 ? 'material' : 'materiales'} con existencia`}
              detalle="Lo que sobra se registra como traslado (a la bodega de la empresa u otra obra); lo que falta o se dañó, como ajuste.">
              {r.materiales_con_existencia > 0 && (
                <>
                  {bodega && <button type="button" className="boton-principal" disabled={!!ocupado || !enLinea} onClick={() => void trasladarSobrante()}>{ocupado === 'sobrante' ? 'Registrando…' : 'Trasladar todo el sobrante'}</button>}
                  <Link to={`${raiz}/inventario`} className="boton">Ver inventario</Link>
                  {!bodega && <span className="text-sm text-tenue">El traslado lo registra el bodeguero o el residente.</span>}
                </>
              )}
            </Punto>
            <Punto bloquea listo={r.herramientas_asignadas === 0}
              titulo={r.herramientas_asignadas === 0 ? 'Sin herramientas asignadas' : `${r.herramientas_asignadas} ${r.herramientas_asignadas === 1 ? 'herramienta asignada' : 'herramientas asignadas'}${r.herramientas_prestadas ? ` (${r.herramientas_prestadas} prestadas)` : ''}`}
              detalle="Se devuelven las prestadas y se mueven a la bodega de la empresa u otro proyecto.">
              {r.herramientas_asignadas > 0 && (
                <>
                  {moverHerr && r.herramientas_asignadas > r.herramientas_prestadas && (
                    <button type="button" className="boton-principal" disabled={!!ocupado || !enLinea} onClick={() => void devolverHerramientas()}>
                      {ocupado === 'herramientas' ? 'Moviendo…' : r.herramientas_prestadas ? 'Mover las no prestadas a la bodega de la empresa' : 'Mover todas a la bodega de la empresa'}
                    </button>
                  )}
                  <Link to={`${raiz}/herramientas`} className="boton">Ver herramientas</Link>
                </>
              )}
            </Punto>
            <Punto bloquea listo={r.compras_pendientes === 0}
              titulo={r.compras_pendientes === 0 ? 'Sin compras urgentes pendientes' : `${r.compras_pendientes} ${r.compras_pendientes === 1 ? 'compra urgente pendiente' : 'compras urgentes pendientes'}`}
              detalle="Bodega las confirma o las rechaza.">
              {r.compras_pendientes > 0 && <Link to={`${raiz}/compras-urgentes`} className="boton">Ver compras urgentes</Link>}
            </Punto>
            {r.entradas_sin_revisar > 0 && (
              <Punto titulo={`${r.entradas_sin_revisar} ${r.entradas_sin_revisar === 1 ? 'entrada' : 'entradas'} sin revisar`} detalle="Tienen diferencias pendientes de revisión. Puedes archivar aunque queden pendientes.">
                <Link to={`${raiz}/movimientos`} className="boton">Ver movimientos</Link>
              </Punto>
            )}
            {r.requisiciones_abiertas > 0 && (
              <Punto titulo={`${r.requisiciones_abiertas} ${r.requisiciones_abiertas === 1 ? 'requisición abierta' : 'requisiciones abiertas'}`} detalle="Siguen en borrador, enviadas, aprobadas o compradas. No impide archivar.">
                <Link to={`${raiz}/requisiciones`} className="boton">Ver requisiciones</Link>
              </Punto>
            )}
            {(r.solicitudes_pendientes ?? 0) > 0 && (
              <Punto titulo={`${r.solicitudes_pendientes} ${r.solicitudes_pendientes === 1 ? 'solicitud de herramienta pendiente' : 'solicitudes de herramientas pendientes'}`} detalle="Bodega las entrega o las rechaza. No impide archivar.">
                <Link to={`${raiz}/herramientas`} className="boton">Ver herramientas</Link>
              </Punto>
            )}
            {r.lineas_costo_estimado > 0 && (
              <Punto titulo={`${r.lineas_costo_estimado} ${r.lineas_costo_estimado === 1 ? 'línea' : 'líneas'} con costo estimado`} detalle="Conviene que Compras registre el costo real antes de archivar, para que el reporte final use costos reales. No impide archivar.">
                <Link to={`${raiz}/inicio`} className="boton">Ir a Inicio</Link>
              </Punto>
            )}
          </ul>
        </section>
      )}

      {proyecto.permisos.verCostos && c && (
        <section className="tarjeta grid gap-2 p-4">
          <h2 className="font-semibold">{archivado ? 'Reporte final' : 'Vista previa del reporte final'} <Llave /></h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
            <Cifra nombre="Recibido" valor={c.recibido_usd} />
            <Cifra nombre="Consumido" valor={c.consumido_usd} />
            <Cifra nombre="Sobrante trasladado" valor={c.trasladado_usd} />
            <Cifra nombre="Ajustes (mermas)" valor={c.ajustes_usd} />
            <Cifra nombre="En bodega" valor={c.existencia_usd} />
            <Cifra nombre="Presupuesto" valor={c.presupuesto_usd} />
          </dl>
          {c.consumido_pct_presupuesto != null && <p className="text-sm text-tenue">Consumido: {Number(c.consumido_pct_presupuesto).toFixed(1)} % del presupuesto.</p>}
          <SaldoFinal proyecto={proyecto.id} archivado={archivado} />
        </section>
      )}

      {!archivado && puedeArchivar(proyecto) && (
        <section className="tarjeta grid gap-3 p-4">
          <label className="grid gap-1">
            <span className="etiqueta">Nota de cierre (opcional)</span>
            <input id="cierre-nota" className="campo" maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej.: obra terminada y entregada al cliente" />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="boton-principal" disabled={bloqueos > 0 || !!ocupado || !enLinea} onClick={() => void archivar()}>
              {ocupado === 'archivar' ? 'Archivando…' : 'Archivar proyecto'}
            </button>
            {bloqueos > 0 && <span className="text-sm text-tenue">Se activa cuando los puntos en rojo estén listos.</span>}
          </div>
        </section>
      )}
      {!archivado && !puedeArchivar(proyecto) && <p className="text-sm text-tenue">El archivado lo hace el supervisor general del proyecto o el administrador.</p>}

      {archivado && proyecto.permisos.esAdmin && (
        <section className="tarjeta grid gap-3 p-4">
          <h2 className="font-semibold">Reabrir proyecto</h2>
          <p className="text-sm text-tenue">Vuelve a admitir movimientos. El motivo queda en la bitácora.</p>
          <label className="grid gap-1">
            <span className="etiqueta">Motivo</span>
            <input id="reabrir-motivo" className="campo" maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: trabajos adicionales del cliente" />
          </label>
          <div>
            <button type="button" className="boton" disabled={!!ocupado || !enLinea} onClick={() => void reabrir()}>{ocupado === 'reabrir' ? 'Reabriendo…' : 'Reabrir proyecto'}</button>
          </div>
        </section>
      )}
    </div>
  );
}

function Punto({ titulo, detalle, listo, bloquea, children }: { titulo: string; detalle: string; listo?: boolean; bloquea?: boolean; children?: ReactNode }) {
  return (
    <li className="grid gap-2 px-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        {bloquea ? (listo ? <Pill tipo="ok">Listo</Pill> : <Pill tipo="error">Pendiente</Pill>) : <Pill tipo="alerta">Aviso</Pill>}
        <span className="font-medium">{titulo}</span>
      </div>
      {!listo && <p className="text-sm text-tenue">{detalle}</p>}
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </li>
  );
}

function Cifra({ nombre, valor }: { nombre: string; valor: number | null }) {
  return (
    <div className="grid">
      <dt className="text-xs text-tenue">{nombre}</dt>
      <dd className="num font-semibold">{valor == null ? '—' : fmtUsd(Number(valor))}</dd>
    </div>
  );
}
