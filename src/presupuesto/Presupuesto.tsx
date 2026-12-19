import { useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { exportarExcel, nombreArchivo } from '../lib/excel';
import { fmtNumero, fmtUsd } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { useCambiosEnVivo } from '../lib/useCambiosEnVivo';
import { leerNumero } from '../catalogo/api';
import { useProyecto, type ProyectoActual } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Llave, Vacio } from '../ui/Estados';
import {
  disponible, etiquetaPartida, puedeEditarPresupuesto, refrescarPresupuesto, usePartidas, useEstadoPartidas, usoPct,
  type EstadoPartida,
} from './api';
import { PillPartida } from './Partidas';
import { PresupuestoFrentes } from './PresupuestoFrentes';
import { Imprevistos } from './Imprevistos';
import { ProyeccionCierre } from './ProyeccionCierre';

export function Presupuesto() {
  const proyecto = useProyecto();
  const estado = useEstadoPartidas(proyecto.id, proyecto.permisos.verCostos);
  const partidas = usePartidas(proyecto.id);
  useCambiosEnVivo(proyecto.permisos.verCostos ? proyecto.id : undefined,
    ['movimientos', 'requisiciones', 'compras_urgentes', 'cotizaciones', 'cotizacion_lineas', 'imprevistos'], [['presupuesto', proyecto.id]]);
  const edita = puedeEditarPresupuesto(proyecto);
  const veFrentes = proyecto.permisos.esAdmin || !['residente', 'bodeguero'].includes(proyecto.permisos.rol ?? '');
  const [editando, setEditando] = useState<string | 'nueva' | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const filas = estado.data ?? [];
  const conPartida = filas.filter((f) => f.partida_id);
  const sinPartida = filas.find((f) => !f.partida_id);
  const tot = useMemo(() => {
    const s = (k: keyof EstadoPartida) => filas.reduce((n, f) => n + (Number(f[k]) || 0), 0);
    return {
      materiales: s('materiales_usd'), manoObra: s('mano_obra_usd'), indirectos: s('indirectos_usd'),
      ejecutado: s('ejecutado_usd'), comprometido: s('comprometido_usd'),
    };
  }, [filas]);

  if (!proyecto.permisos.verCostos) {
    return (
      <div className="grid gap-4">
        <h1 className="text-2xl font-bold">Presupuesto</h1>
        <Aviso>El presupuesto lo ve quien tiene el permiso «ver costos» en este proyecto.</Aviso>
      </div>
    );
  }

  const general = tot.materiales + tot.manoObra + tot.indirectos;
  const usado = tot.ejecutado + tot.comprometido;
  const pct = tot.materiales > 0 ? (usado / tot.materiales) * 100 : null;

  function listo(texto: string) {
    setEditando(null);
    setAviso(texto || null);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Presupuesto <Llave /></h1>
          <p className="text-sm text-tenue">
            Por partidas: materiales, mano de obra e indirectos. El monto de materiales de cada partida es el máximo que Compras puede gastar en ella; pasarlo solo avisa.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {proyecto.permisos.exportar && filas.length > 0 && <BotonExportar proyecto={proyecto} filas={filas} />}
          {edita && editando !== 'nueva' && <button type="button" className="boton-principal" onClick={() => { setAviso(null); setEditando('nueva'); }}>＋ Partida</button>}
        </div>
      </div>

      {estado.isPending || partidas.isPending ? <Cargando /> : estado.isError ? <ErrorDeCarga error={estado.error} reintentar={() => void estado.refetch()} /> : (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Cifra nombre="Presupuesto general" valor={fmtUsd(general)} />
            <Cifra nombre="Materiales (máximo de compras)" valor={fmtUsd(tot.materiales)} />
            <Cifra nombre="Mano de obra" valor={fmtUsd(tot.manoObra)} />
            <Cifra nombre="Indirectos" valor={fmtUsd(tot.indirectos)} />
          </section>

          {tot.materiales > 0 && (
            <section className="tarjeta grid gap-2 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span>Materiales: <b>{fmtUsd(tot.ejecutado)}</b> ejecutado · <b>{fmtUsd(tot.comprometido)}</b> comprometido · <b className={tot.materiales - usado < 0 ? 'text-error' : ''}>{fmtUsd(tot.materiales - usado)}</b> disponible</span>
                {pct != null && <span className="text-tenue">{fmtNumero(Math.round(pct * 10) / 10)} % usado</span>}
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-suave">
                <div className={`h-full ${pct != null && pct > 100 ? 'bg-error' : pct != null && pct >= 90 ? 'bg-alerta' : 'bg-acento'}`} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
              </div>
              <p className="text-xs text-tenue">Ejecutado: entradas y compras urgentes confirmadas. Comprometido: lo que falta recibir de requisiciones compradas y las compras urgentes pendientes.</p>
            </section>
          )}

          <ProyeccionCierre proyecto={proyecto.id} />

          {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
          {editando === 'nueva' && <FormPartida proyecto={proyecto} listo={listo} />}

          {conPartida.length === 0 ? (
            <Vacio titulo="Este proyecto todavía no tiene presupuesto">
              {edita ? 'Agrega las partidas con «＋ Partida» o impórtalas desde Excel. Si el presupuesto no viene dividido, crea una sola partida «General».' : 'Lo carga el supervisor general o el administrador.'}
            </Vacio>
          ) : (
            <TablaPartidas filas={conPartida} sinPartida={sinPartida} edita={edita} editando={editando} setEditando={(id) => { setAviso(null); setEditando(id); }} proyecto={proyecto} listo={listo} />
          )}
          {!conPartida.length && sinPartida && <TablaPartidas filas={[]} sinPartida={sinPartida} edita={false} editando={null} setEditando={() => undefined} proyecto={proyecto} listo={listo} />}

          <Imprevistos key={`imprevistos-${proyecto.id}`} proyecto={proyecto} />
          {veFrentes && <PresupuestoFrentes key={`frentes-${proyecto.id}`} proyecto={proyecto} materialesPartidas={tot.materiales} />}
          {edita && <ImportarPartidas proyecto={proyecto} existentes={partidas.data ?? []} listo={listo} />}
        </>
      )}
    </div>
  );
}

function Cifra({ nombre, valor }: { nombre: string; valor: ReactNode }) {
  return (
    <div className="tarjeta grid gap-0.5 p-3">
      <span className="text-xs text-tenue">{nombre}</span>
      <span className="num text-lg font-bold">{valor}</span>
    </div>
  );
}

function TablaPartidas({ filas, sinPartida, edita, editando, setEditando, proyecto, listo }: {
  filas: EstadoPartida[]; sinPartida?: EstadoPartida; edita: boolean; editando: string | null;
  setEditando: (id: string | null) => void; proyecto: ProyectoActual; listo: (t: string) => void;
}) {
  return (
    <div className="grid gap-2">
      {/* Celular: tarjetas */}
      <ul className="grid gap-2 md:hidden">
        {[...filas, ...(sinPartida ? [sinPartida] : [])].map((f) => (
          <li key={f.partida_id ?? 'sin'} className="tarjeta grid gap-1 p-3">
            {f.partida_id && editando === f.partida_id ? <FormPartida proyecto={proyecto} fila={f} listo={listo} /> : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold">{f.partida_id ? etiquetaPartida(f) : 'Sin partida'}</span>
                  {f.partida_id && <PillPartida e={f} />}
                </div>
                {f.partida_id && <span className="text-sm text-tenue">Materiales {fmtUsd(f.materiales_usd)} · M. de obra {fmtUsd(f.mano_obra_usd)} · Indirectos {fmtUsd(f.indirectos_usd)}</span>}
                <span className="text-sm">Ejecutado {fmtUsd(f.ejecutado_usd)} · Comprometido {fmtUsd(f.comprometido_usd)}{f.partida_id && <> · <b className={disponible(f) < 0 ? 'text-error' : ''}>Disponible {fmtUsd(disponible(f))}</b></>}</span>
                {f.lineas_sin_precio > 0 && <span className="text-xs text-tenue">{f.lineas_sin_precio} {f.lineas_sin_precio === 1 ? 'línea aprobada' : 'líneas aprobadas'} todavía sin precio</span>}
                {!f.partida_id && <span className="text-xs text-tenue">Compras o el supervisor general las asignan desde cada requisición, compra urgente o entrada.</span>}
                {edita && f.partida_id && <button type="button" className="justify-self-start text-sm text-tenue underline" onClick={() => setEditando(f.partida_id)}>Editar</button>}
              </>
            )}
          </li>
        ))}
      </ul>
      {/* PC: tabla */}
      <div className="tarjeta hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-tenue">
            <tr className="border-b border-linea">
              <th className="px-3 py-2 font-medium">Partida</th>
              <th className="px-3 py-2 text-right font-medium">Materiales</th>
              <th className="px-3 py-2 text-right font-medium">Mano de obra</th>
              <th className="px-3 py-2 text-right font-medium">Indirectos</th>
              <th className="px-3 py-2 text-right font-medium">Ejecutado</th>
              <th className="px-3 py-2 text-right font-medium">Comprometido</th>
              <th className="px-3 py-2 text-right font-medium">Disponible</th>
              <th className="px-3 py-2 font-medium">Estado</th>
              {edita && <th className="px-3 py-2" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-linea">
            {filas.map((f) => editando === f.partida_id ? (
              <tr key={f.partida_id}><td colSpan={edita ? 9 : 8} className="p-2"><FormPartida proyecto={proyecto} fila={f} listo={listo} /></td></tr>
            ) : (
              <tr key={f.partida_id} className="hover:bg-suave">
                <td className="px-3 py-2">
                  <span className="font-medium">{etiquetaPartida(f)}</span>
                  {f.lineas_sin_precio > 0 && <span className="block text-xs text-tenue">{f.lineas_sin_precio} {f.lineas_sin_precio === 1 ? 'línea aprobada' : 'líneas aprobadas'} sin precio</span>}
                </td>
                <td className="num px-3 py-2 text-right">{fmtUsd(f.materiales_usd)}</td>
                <td className="num px-3 py-2 text-right text-tenue">{fmtUsd(f.mano_obra_usd)}</td>
                <td className="num px-3 py-2 text-right text-tenue">{fmtUsd(f.indirectos_usd)}</td>
                <td className="num px-3 py-2 text-right">{fmtUsd(f.ejecutado_usd)}</td>
                <td className="num px-3 py-2 text-right">{fmtUsd(f.comprometido_usd)}</td>
                <td className={`num px-3 py-2 text-right font-semibold ${disponible(f) < 0 ? 'text-error' : ''}`}>{fmtUsd(disponible(f))}</td>
                <td className="px-3 py-2"><PillPartida e={f} />{usoPct(f) != null && <span className="ml-1 text-xs text-tenue">{fmtNumero(Math.round(usoPct(f)! ))} %</span>}</td>
                {edita && <td className="px-3 py-2 text-right"><button type="button" className="text-tenue underline hover:text-tinta" onClick={() => setEditando(f.partida_id)}>Editar</button></td>}
              </tr>
            ))}
            {sinPartida && (
              <tr className="bg-alerta-fondo/40">
                <td className="px-3 py-2"><span className="font-medium">Sin partida</span><span className="block text-xs text-tenue">Asígnalas desde cada requisición, compra urgente o entrada.</span></td>
                <td className="px-3 py-2 text-right text-tenue">—</td>
                <td className="px-3 py-2 text-right text-tenue">—</td>
                <td className="px-3 py-2 text-right text-tenue">—</td>
                <td className="num px-3 py-2 text-right">{fmtUsd(sinPartida.ejecutado_usd)}</td>
                <td className="num px-3 py-2 text-right">{fmtUsd(sinPartida.comprometido_usd)}</td>
                <td className="px-3 py-2 text-right text-tenue">—</td>
                <td className="px-3 py-2" />
                {edita && <td />}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FormPartida({ proyecto, fila, listo }: { proyecto: ProyectoActual; fila?: EstadoPartida; listo: (t: string) => void }) {
  const qc = useQueryClient();
  const enLinea = useEnLinea();
  const [codigo, setCodigo] = useState(fila?.codigo ?? '');
  const [nombre, setNombre] = useState(fila?.nombre ?? '');
  const [materiales, setMateriales] = useState(fila ? String(fila.materiales_usd) : '');
  const [manoObra, setManoObra] = useState(fila ? String(fila.mano_obra_usd) : '');
  const [indirectos, setIndirectos] = useState(fila ? String(fila.indirectos_usd) : '');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const pre = fila ? `partida-${fila.partida_id!.slice(0, 8)}` : 'partida-nueva';

  const monto = (t: string) => (t.trim() ? leerNumero(t.replace(/[$\s]/g, '')) : 0);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return setError('Escribe el nombre de la partida.');
    const m = monto(materiales), mo = monto(manoObra), ind = monto(indirectos);
    if ([m, mo, ind].some((x) => x == null || x < 0)) return setError('Los montos deben ser números mayores o iguales que cero.');
    setError(null);
    setGuardando(true);
    try {
      let id = fila?.partida_id ?? null;
      if (id) {
        const r1 = await supabase.from('partidas').update({ codigo, nombre }).eq('id', id).select('id').single();
        if (r1.error) throw r1.error;
        const r2 = await supabase.from('partida_montos').update({ materiales_usd: m!, mano_obra_usd: mo!, indirectos_usd: ind! }).eq('partida_id', id).select('partida_id').maybeSingle();
        if (r2.error) throw r2.error;
        if (!r2.data) {
          const r3 = await supabase.from('partida_montos').insert({ partida_id: id, proyecto_id: proyecto.id, materiales_usd: m!, mano_obra_usd: mo!, indirectos_usd: ind! });
          if (r3.error) throw r3.error;
        }
      } else {
        const r1 = await supabase.from('partidas').insert({ proyecto_id: proyecto.id, codigo, nombre }).select('id').single();
        if (r1.error) throw r1.error;
        id = r1.data.id;
        const r2 = await supabase.from('partida_montos').insert({ partida_id: id, proyecto_id: proyecto.id, materiales_usd: m!, mano_obra_usd: mo!, indirectos_usd: ind! });
        if (r2.error) throw r2.error;
      }
      await refrescarPresupuesto(qc, proyecto.id);
      listo(fila ? 'Partida actualizada.' : 'Partida agregada.');
    } catch (err) {
      setError((err as { code?: string }).code === '23505' ? 'Ya existe una partida con ese nombre en el proyecto.' : mensajeDeError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function borrar() {
    if (!fila?.partida_id || !window.confirm(`¿Borrar la partida «${fila.nombre}»?`)) return;
    setGuardando(true);
    const { error: err } = await supabase.from('partidas').delete().eq('id', fila.partida_id).select('id').single();
    setGuardando(false);
    if (err) return setError(mensajeDeError(err));
    await refrescarPresupuesto(qc, proyecto.id);
    listo('Partida borrada.');
  }

  return (
    <form className="tarjeta grid gap-3 border-tinta p-4" onSubmit={guardar}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,7rem)_minmax(0,1fr)]">
        <label className="grid gap-1">
          <span className="etiqueta">Código (opcional)</span>
          <input id={`${pre}-codigo`} className="campo" autoComplete="off" value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="Ej.: 2.1" />
        </label>
        <label className="grid gap-1">
          <span className="etiqueta">Partida</span>
          <input id={`${pre}-nombre`} className="campo" autoComplete="off" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Iluminación nivel 1" />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <CampoMonto id={`${pre}-materiales`} etiqueta="Materiales (USD)" valor={materiales} cambiar={setMateriales} />
        <CampoMonto id={`${pre}-mano-obra`} etiqueta="Mano de obra (USD)" valor={manoObra} cambiar={setManoObra} />
        <CampoMonto id={`${pre}-indirectos`} etiqueta="Indirectos (USD)" valor={indirectos} cambiar={setIndirectos} />
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button className="boton-principal" type="submit" disabled={guardando || !enLinea}>{guardando ? 'Guardando…' : fila ? 'Guardar' : 'Agregar partida'}</button>
        <button type="button" className="boton" onClick={() => listo('')}>Cancelar</button>
        {fila && <button type="button" className="boton ml-auto" disabled={guardando} onClick={() => void borrar()}>Borrar</button>}
      </div>
    </form>
  );
}

function CampoMonto({ id, etiqueta, valor, cambiar }: { id: string; etiqueta: string; valor: string; cambiar: (v: string) => void }) {
  return (
    <label className="grid gap-1">
      <span className="etiqueta">{etiqueta}</span>
      <input id={id} className="campo num" inputMode="decimal" autoComplete="off" value={valor} onChange={(e) => cambiar(e.target.value)} placeholder="0.00" />
    </label>
  );
}

// -----------------------------------------------------------------------------
// Excel
// -----------------------------------------------------------------------------
function BotonExportar({ proyecto, filas }: { proyecto: ProyectoActual; filas: EstadoPartida[] }) {
  const [ocupado, setOcupado] = useState(false);
  async function exportar() {
    setOcupado(true);
    try {
      await exportarExcel(nombreArchivo('presupuesto', proyecto.codigo), [{
        nombre: 'Presupuesto',
        notas: [`Presupuesto por partidas · ${proyecto.codigo} · ${proyecto.nombre}`, 'Ejecutado: entradas y compras urgentes confirmadas. Comprometido: pendiente de requisiciones compradas y compras urgentes pendientes.'],
        columnas: [
          { titulo: 'Código', valor: (f: EstadoPartida) => f.codigo ?? '', ancho: 10 },
          { titulo: 'Partida', valor: (f: EstadoPartida) => f.nombre, ancho: 36 },
          { titulo: 'Materiales', valor: (f: EstadoPartida) => f.partida_id ? f.materiales_usd : null, formato: 'usd' },
          { titulo: 'Mano de obra', valor: (f: EstadoPartida) => f.partida_id ? f.mano_obra_usd : null, formato: 'usd' },
          { titulo: 'Indirectos', valor: (f: EstadoPartida) => f.partida_id ? f.indirectos_usd : null, formato: 'usd' },
          { titulo: 'Ejecutado', valor: (f: EstadoPartida) => f.ejecutado_usd, formato: 'usd' },
          { titulo: 'Comprometido', valor: (f: EstadoPartida) => f.comprometido_usd, formato: 'usd' },
          { titulo: 'Disponible materiales', valor: (f: EstadoPartida) => f.partida_id ? disponible(f) : null, formato: 'usd', ancho: 20 },
        ],
        filas,
      }]);
    } finally {
      setOcupado(false);
    }
  }
  return <button type="button" className="boton" disabled={ocupado} onClick={() => void exportar()}>{ocupado ? 'Preparando…' : 'Exportar a Excel'}</button>;
}

type FilaImportada = { fila: number; codigo: string; nombre: string; materiales: number; manoObra: number; indirectos: number; error?: string };

const normal = (t: unknown) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

function ImportarPartidas({ proyecto, existentes, listo }: { proyecto: ProyectoActual; existentes: { id: string; nombre: string }[]; listo: (t: string) => void }) {
  const qc = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const [filas, setFilas] = useState<FilaImportada[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function plantilla() {
    await exportarExcel(nombreArchivo('plantilla-presupuesto', proyecto.codigo), [{
      nombre: 'Partidas',
      notas: ['Una fila por partida. Si el presupuesto no viene dividido, deja una sola fila «General».', 'Montos en USD. Si la partida ya existe (mismo nombre), se actualizan sus montos.'],
      columnas: [
        { titulo: 'Código', valor: (f: string[]) => f[0], ancho: 10 },
        { titulo: 'Partida', valor: (f: string[]) => f[1], ancho: 36 },
        { titulo: 'Materiales', valor: () => null, formato: 'usd', ancho: 14 },
        { titulo: 'Mano de obra', valor: () => null, formato: 'usd', ancho: 14 },
        { titulo: 'Indirectos', valor: () => null, formato: 'usd', ancho: 14 },
      ],
      filas: [['1', 'General']],
    }]);
  }

  async function leer(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setError(null);
    setFilas(null);
    try {
      const { default: leerExcel } = await import('read-excel-file/browser');
      const hojas = await leerExcel(archivo);
      let encontrado: FilaImportada[] | null = null;
      for (const h of hojas) {
        const datos = h.data as unknown[][];
        const iTit = datos.slice(0, 20).findIndex((r) => (r ?? []).some((c) => normal(c) === 'partida'));
        if (iTit < 0) continue;
        const tit = datos[iTit]!.map(normal);
        const col = (pred: (t: string) => boolean) => tit.findIndex(pred);
        const cCod = col((t) => t.startsWith('codigo')), cNom = col((t) => t === 'partida' || t === 'nombre');
        const cMat = col((t) => t.startsWith('material')), cMo = col((t) => t.startsWith('mano')), cInd = col((t) => t.startsWith('indirecto'));
        const num = (v: unknown) => (v == null || v === '' ? 0 : typeof v === 'number' ? v : leerNumero(String(v).replace(/[$\s]/g, '').replace(/,(?=\d{3}\b)/g, '')));
        encontrado = datos.slice(iTit + 1).map((r, i) => {
          const nombre = String(r?.[cNom] ?? '').trim();
          const m = cMat >= 0 ? num(r?.[cMat]) : 0, mo = cMo >= 0 ? num(r?.[cMo]) : 0, ind = cInd >= 0 ? num(r?.[cInd]) : 0;
          const f: FilaImportada = { fila: iTit + i + 2, codigo: cCod >= 0 ? String(r?.[cCod] ?? '').trim() : '', nombre, materiales: m ?? 0, manoObra: mo ?? 0, indirectos: ind ?? 0 };
          if (!nombre) f.error = 'Falta el nombre de la partida';
          else if ([m, mo, ind].some((x) => x == null || x < 0)) f.error = 'Un monto no es un número válido';
          return f;
        }).filter((f) => f.nombre || f.materiales || f.manoObra || f.indirectos);
        break;
      }
      if (!encontrado) throw new Error('No encontré la columna «Partida». Usa la plantilla.');
      const vistos = new Set<string>();
      for (const f of encontrado) {
        const k = normal(f.nombre);
        if (!f.error && vistos.has(k)) f.error = 'Partida repetida en el archivo';
        vistos.add(k);
      }
      setFilas(encontrado);
    } catch (err) {
      setError(err instanceof Error && err.message.startsWith('No encontré') ? err.message : 'No se pudo leer el archivo. Debe ser un Excel (.xlsx).');
    }
  }

  async function importar() {
    if (!filas) return;
    setOcupado(true);
    setError(null);
    try {
      const porNombre = new Map(existentes.map((p) => [normal(p.nombre), p.id]));
      let nuevas = 0, actualizadas = 0;
      for (const f of filas) {
        let id = porNombre.get(normal(f.nombre));
        if (id) {
          const r = await supabase.from('partidas').update({ codigo: f.codigo }).eq('id', id).select('id').single();
          if (r.error) throw r.error;
          const montos = { materiales_usd: f.materiales, mano_obra_usd: f.manoObra, indirectos_usd: f.indirectos };
          const r2 = await supabase.from('partida_montos').update(montos).eq('partida_id', id).select('partida_id').maybeSingle();
          if (r2.error) throw r2.error;
          if (!r2.data) {
            const r3 = await supabase.from('partida_montos').insert({ partida_id: id, proyecto_id: proyecto.id, ...montos });
            if (r3.error) throw r3.error;
          }
          actualizadas++;
        } else {
          const r = await supabase.from('partidas').insert({ proyecto_id: proyecto.id, codigo: f.codigo, nombre: f.nombre }).select('id').single();
          if (r.error) throw r.error;
          id = r.data.id;
          const r2 = await supabase.from('partida_montos').insert({ partida_id: id, proyecto_id: proyecto.id, materiales_usd: f.materiales, mano_obra_usd: f.manoObra, indirectos_usd: f.indirectos });
          if (r2.error) throw r2.error;
          nuevas++;
        }
      }
      await refrescarPresupuesto(qc, proyecto.id);
      setFilas(null);
      listo(`Presupuesto importado: ${nuevas} ${nuevas === 1 ? 'partida nueva' : 'partidas nuevas'} y ${actualizadas} ${actualizadas === 1 ? 'actualizada' : 'actualizadas'}.`);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setOcupado(false);
    }
  }

  const errores = filas?.filter((f) => f.error).length ?? 0;
  return (
    <section className="tarjeta grid gap-3 p-4">
      <div className="grid gap-0.5">
        <h2 className="font-semibold">Importar partidas desde Excel</h2>
        <p className="text-sm text-tenue">Columnas: Código (opcional), Partida, Materiales, Mano de obra e Indirectos. Si una partida ya existe (mismo nombre), se actualizan sus montos.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="boton" onClick={() => void plantilla()}>Descargar plantilla</button>
        <input ref={entrada} id="importar-partidas" type="file" className="sr-only" accept=".xlsx" onChange={(e) => void leer(e)} />
        <button type="button" className="boton" onClick={() => entrada.current?.click()}>Elegir archivo</button>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {filas && (
        <>
          <ul className="divide-y divide-linea rounded-md border border-linea text-sm">
            {filas.map((f) => (
              <li key={f.fila} className="flex flex-wrap justify-between gap-2 px-3 py-1.5">
                <span>Fila {f.fila}: <b>{f.codigo ? `${f.codigo} · ` : ''}{f.nombre || '—'}</b>{f.error && <span className="ml-2 text-error">{f.error}</span>}</span>
                <span className="num text-tenue">{fmtUsd(f.materiales)} · {fmtUsd(f.manoObra)} · {fmtUsd(f.indirectos)}</span>
              </li>
            ))}
          </ul>
          {errores > 0 ? <Aviso tipo="error">Corrige {errores === 1 ? 'la fila con error' : `las ${errores} filas con error`} y vuelve a subir el archivo.</Aviso> : (
            <div><button type="button" className="boton-principal" disabled={ocupado || filas.length === 0} onClick={() => void importar()}>{ocupado ? 'Importando…' : `Importar ${filas.length} ${filas.length === 1 ? 'partida' : 'partidas'}`}</button></div>
          )}
        </>
      )}
    </section>
  );
}
