import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { mensajeDeError } from '../lib/errores';
import { fmtCantidad, hoySV } from '../lib/formato';
import { leerNumero } from '../registrar/LineasMaterial';
import { SelectorProveedor } from '../registrar/SelectorProveedor';
import { Aviso } from '../ui/Estados';
import { nombreTransporte, type Cotizacion, type LineaParaCotizar, type Transporte } from './useCotizaciones';

type Props = {
  requisicionId: string;
  lineas: LineaParaCotizar[];
  cotizacion?: Cotizacion;
  enLinea: boolean;
  cancelar: () => void;
  guardada: () => Promise<void>;
};

export function FormularioCotizacion({ requisicionId, lineas, cotizacion, enLinea, cancelar, guardada }: Props) {
  const datos = cotizacion?.datos;
  const [proveedor, setProveedor] = useState(datos?.proveedor_id ?? '');
  const [referencia, setReferencia] = useState(datos?.referencia ?? '');
  const [fecha, setFecha] = useState(datos?.fecha ?? hoySV());
  const [validez, setValidez] = useState(datos?.valida_hasta ?? '');
  const [credito, setCredito] = useState(String(datos?.credito_dias ?? 0));
  const [entrega, setEntrega] = useState(String(datos?.entrega_dias ?? 0));
  const [transporte, setTransporte] = useState<Transporte>((datos?.transporte as Transporte | undefined) ?? 'incluido');
  const [costo, setCosto] = useState(String(datos?.costo_transporte_usd ?? 0));
  const [notas, setNotas] = useState(datos?.notas ?? '');
  const [precios, setPrecios] = useState(() => Object.fromEntries(lineas.map(({ id }) => {
    const precio = cotizacion?.precios[id];
    return [id, { valor: precio == null ? '' : String(precio), sinOferta: !!cotizacion && precio == null }];
  })));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!enLinea || guardando) return;
    setError(null);
    if (!proveedor) {
      setError('Elige el proveedor.');
      return;
    }
    const costoTransporte = transporte === 'incluido' ? 0 : leerNumero(costo);
    if (costoTransporte == null || costoTransporte < 0) {
      setError('Indica un costo válido de transporte.');
      return;
    }
    const cotizadas = lineas.filter((l) => !precios[l.id]?.sinOferta)
      .map((l) => ({ linea_id: l.id, precio_unitario: leerNumero(precios[l.id]?.valor ?? '') }));
    if (cotizadas.some((l) => l.precio_unitario == null || l.precio_unitario < 0)) {
      setError('Escribe un precio válido o marca «No lo cotizó» en cada línea.');
      return;
    }

    setGuardando(true);
    try {
      const { error: fallo } = await supabase.rpc('guardar_cotizacion', {
        p_requisicion: requisicionId,
        ...(cotizacion ? { p_cotizacion: cotizacion.cotizacion_id } : {}),
        p_datos: {
          proveedor_id: proveedor, referencia: referencia.trim() || null, fecha, valida_hasta: validez || null,
          credito_dias: Number(credito), entrega_dias: Number(entrega), transporte,
          costo_transporte_usd: costoTransporte, notas: notas.trim() || null,
        },
        p_lineas: cotizadas,
      });
      if (fallo) throw fallo;
      await guardada();
    } catch (fallo) {
      setError(mensajeDeError(fallo));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form className="tarjeta grid gap-4 p-4" onSubmit={(evento) => void guardar(evento)} aria-label="Datos de la cotización">
      <fieldset disabled={guardando} className="grid min-w-0 gap-4">
        <legend className="mb-3 font-semibold">{cotizacion ? 'Editar cotización' : 'Agregar cotización'}</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <SelectorProveedor valor={proveedor} cambiar={setProveedor}
            nombreActual={proveedor === datos?.proveedor_id ? cotizacion?.proveedor : undefined} />
          <label className="grid content-start gap-1">
            <span className="etiqueta">Referencia</span>
            <input className="campo" value={referencia} onChange={(e) => setReferencia(e.target.value)} />
          </label>
          <label className="grid content-start gap-1">
            <span className="etiqueta">Fecha de la oferta</span>
            <input className="campo min-w-0" type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </label>
          <label className="grid content-start gap-1">
            <span className="etiqueta">Válida hasta</span>
            <input className="campo min-w-0" type="date" value={validez} onChange={(e) => setValidez(e.target.value)} />
          </label>
          <label className="grid content-start gap-1">
            <span className="etiqueta">Crédito en días (0 = contado)</span>
            <input className="campo" type="number" min="0" step="1" required value={credito} onChange={(e) => setCredito(e.target.value)} />
          </label>
          <label className="grid content-start gap-1">
            <span className="etiqueta">Entrega en días</span>
            <input className="campo" type="number" min="0" step="1" required value={entrega} onChange={(e) => setEntrega(e.target.value)} />
          </label>
          <label className="grid content-start gap-1">
            <span className="etiqueta">Transporte</span>
            <select className="campo" value={transporte} onChange={(e) => setTransporte(e.target.value as Transporte)}>
              {Object.entries(nombreTransporte).map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
            </select>
          </label>
          {transporte !== 'incluido' && (
            <label className="grid content-start gap-1">
              <span className="etiqueta">{transporte === 'recoger' ? 'Costo estimado del viaje (USD)' : 'Costo del flete (USD)'}</span>
              <input className="campo" inputMode="decimal" required value={costo} onChange={(e) => setCosto(e.target.value)} />
            </label>
          )}
          <label className="grid content-start gap-1 sm:col-span-2 lg:col-span-3">
            <span className="etiqueta">Notas</span>
            <textarea className="campo min-h-16" value={notas} onChange={(e) => setNotas(e.target.value)} />
          </label>
        </div>
        <ul className="divide-y divide-linea rounded-md border border-linea">
          {lineas.map((l) => {
            const precio = precios[l.id] ?? { valor: '', sinOferta: false };
            return (
              <li key={l.id} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_12rem_8rem] sm:items-center">
                <div>
                  <p className="font-medium">{l.material?.descripcion}</p>
                  <p className="text-xs text-tenue">{l.material?.codigo} · {fmtCantidad(l.cantidad, l.unidad)}</p>
                </div>
                <label className="grid gap-1">
                  <span className="etiqueta">Precio por {l.unidad} (USD)</span>
                  <input className="campo num" inputMode="decimal" disabled={precio.sinOferta}
                    aria-label={`Precio por ${l.unidad} de ${l.material?.descripcion ?? 'esta línea'}`}
                    value={precio.valor} onChange={(e) => {
                      const valor = e.target.value;
                      setPrecios((actuales) => ({ ...actuales, [l.id]: { ...precio, valor } }));
                    }} />
                </label>
                <label className="flex min-h-10 items-center gap-2 text-sm">
                  <input type="checkbox" checked={precio.sinOferta}
                    aria-label={`No lo cotizó: ${l.material?.descripcion ?? 'esta línea'}`}
                    onChange={(e) => {
                      const sinOferta = e.target.checked;
                      setPrecios((actuales) => ({ ...actuales, [l.id]: { ...precio, sinOferta } }));
                    }} /> No lo cotizó
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <button className="boton-principal" disabled={guardando || !enLinea}>{guardando ? 'Guardando…' : 'Guardar cotización'}</button>
        <button className="boton" type="button" onClick={cancelar} disabled={guardando}>Cancelar</button>
      </div>
    </form>
  );
}
