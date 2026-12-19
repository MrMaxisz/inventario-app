import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { supabase, type Enums } from '../lib/supabase';
import { useMateriales, useProveedores, type MaterialCatalogo } from '../lib/catalogo';
import { subirComprobante } from '../lib/fotos';
import { mensajeDeError } from '../lib/errores';
import { fmtUsd, hoySV } from '../lib/formato';
import { useEnLinea } from '../lib/useEnLinea';
import { CABECERA_CLAVE_ENVIO, useClaveEnvio } from '../lib/claveEnvio';
import { useProyecto } from '../proyectos/proyecto';
import { Aviso, Cargando, ErrorDeCarga, Vacio } from '../ui/Estados';
import { LineasMaterial, leerNumero, type Linea } from '../registrar/LineasMaterial';
import { SelectorMaterial } from '../registrar/SelectorMaterial';
import { CampoFoto, type FotoLista } from '../registrar/CampoFoto';

const OTRA = '__otra__';

const DOCUMENTOS: { valor: Enums['tipo_documento']; nombre: string }[] = [
  { valor: 'ticket', nombre: 'Ticket' },
  { valor: 'factura', nombre: 'Factura' },
  { valor: 'ccf', nombre: 'CCF' },
  { valor: 'otro', nombre: 'Otro' },
];

let contador = 0;
const nuevaClave = () => `u${++contador}`;

const subtotal = (l: Linea) => (leerNumero(l.cantidad) ?? 0) * (leerNumero(l.costo) ?? 0);
const centavos = (n: number) => Math.round(n * 100) / 100;

export function NuevaCompraUrgente() {
  const proyecto = useProyecto();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const enLinea = useEnLinea();
  const envio = useClaveEnvio();
  const materiales = useMateriales();
  const proveedores = useProveedores();

  const [proveedorId, setProveedorId] = useState('');
  const [proveedorTexto, setProveedorTexto] = useState('');
  const [docTipo, setDocTipo] = useState<Enums['tipo_documento']>('ticket');
  const [docNumero, setDocNumero] = useState('');
  const [fecha, setFecha] = useState(hoySV());
  const [motivo, setMotivo] = useState('');
  const [total, setTotal] = useState('');
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [foto, setFoto] = useState<FotoLista | null>(null);
  const [paso, setPaso] = useState<'editando' | 'subiendo' | 'guardando'>('editando');
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);
  const fotoSubida = useRef<{ blob: Blob; ruta: string } | null>(null);
  const ocupado = paso !== 'editando';

  const suma = centavos(lineas.reduce((s, l) => s + subtotal(l), 0));
  const totalNum = total.trim() ? leerNumero(total) : suma;
  const otra = proveedorId === OTRA;
  const difiere = totalNum != null && lineas.length > 0 && Math.abs(centavos(totalNum) - suma) >= 0.01;

  const faltantes: string[] = [];
  if (!proveedorId || (otra && !proveedorTexto.trim())) faltantes.push('dónde se compró');
  if (!motivo.trim()) faltantes.push('qué se compró y para qué');
  if (lineas.length === 0) faltantes.push('al menos un material');
  if (lineas.some((l) => (leerNumero(l.cantidad) ?? 0) <= 0)) faltantes.push('las cantidades');
  if (lineas.some((l) => l.costo.trim() === '' || (leerNumero(l.costo) ?? -1) < 0)) faltantes.push('el costo de cada material según el recibo');
  if (totalNum == null || totalNum < 0) faltantes.push('un total válido');
  if (!fecha || fecha > hoySV()) faltantes.push('una fecha de compra que no sea futura');
  if (!foto) faltantes.push('la foto del recibo');

  function agregarMaterial(m: MaterialCatalogo) {
    setLineas((ls) => [...ls, { clave: nuevaClave(), material: m, cantidad: '', unidad: m.unidad_base, costo: '' }]);
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setIntento(true);
    setError(null);
    if (faltantes.length > 0 || !foto || totalNum == null) return;
    if (!enLinea) {
      setError('Sin conexión: no se pudo guardar. Revisa tu internet e inténtalo de nuevo.');
      return;
    }
    try {
      let ruta = fotoSubida.current?.blob === foto.blob ? fotoSubida.current.ruta : null;
      if (!ruta) {
        setPaso('subiendo');
        ruta = await subirComprobante(proyecto.id, foto.blob);
        fotoSubida.current = { blob: foto.blob, ruta };
      }
      setPaso('guardando');
      const { data: compraId, error: errorRpc } = await supabase.rpc('registrar_compra_urgente', {
        p_proyecto: proyecto.id,
        p_motivo: motivo.trim(),
        p_total_usd: centavos(totalNum),
        p_comprobante_ruta: ruta,
        p_lineas: lineas.map((l) => ({ material_id: l.material.id, cantidad: leerNumero(l.cantidad), unidad: l.unidad, costo_unitario: leerNumero(l.costo) })),
        ...(otra ? { p_proveedor_texto: proveedorTexto.trim() } : { p_proveedor: proveedorId }),
        p_documento_tipo: docTipo,
        ...(docNumero.trim() ? { p_documento_numero: docNumero.trim() } : {}),
        p_fecha_compra: fecha,
      }).setHeader(CABECERA_CLAVE_ENVIO, envio.clave);
      if (errorRpc) throw errorRpc;
      await queryClient.invalidateQueries({ queryKey: ['urgentes', proyecto.id] });
      navigate(`/p/${proyecto.id}/compras-urgentes/${compraId}`, { state: { recien: true } });
    } catch (err) {
      setError(mensajeDeError(err));
      setPaso('editando');
    }
  }

  if (!proyecto.permisos.comprasUrgentes || proyecto.estado !== 'activo') {
    return (
      <div className="mx-auto grid max-w-md gap-4">
        <Vacio titulo="No puedes registrar compras urgentes aquí">
          {proyecto.estado !== 'activo' ? 'El proyecto está archivado: solo se puede consultar.' : 'Hace falta el permiso «compras urgentes» en este proyecto. Pídeselo al administrador.'}
        </Vacio>
        <Link to={`/p/${proyecto.id}/compras-urgentes`} className="boton">Ver compras urgentes</Link>
      </div>
    );
  }
  if (materiales.isPending) return <Cargando />;
  if (materiales.isError) return <ErrorDeCarga error={materiales.error} reintentar={() => void materiales.refetch()} />;

  return (
    <form className="grid gap-5" onSubmit={(e) => void guardar(e)} noValidate>
      <div className="grid gap-1">
        <Link to={`/p/${proyecto.id}/compras-urgentes`} className="text-sm text-tenue hover:text-tinta">← Compras urgentes</Link>
        <h1 className="text-2xl font-bold">Nueva compra urgente</h1>
        <p className="text-sm text-tenue">Material comprado de emergencia en ferretería. Queda <b>pendiente</b> y no suma al inventario hasta que bodega la confirme o el supervisor general la apruebe.</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem] xl:items-start">
        <section className="tarjeta grid gap-3 p-4 xl:col-start-1 xl:row-start-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1">
              <label className="etiqueta" htmlFor="ferreteria">Dónde se compró</label>
              <select id="ferreteria" className={`campo ${intento && !proveedorId ? 'border-error' : ''}`} value={proveedorId} disabled={ocupado} onChange={(e) => setProveedorId(e.target.value)}>
                <option value="">{proveedores.isPending ? 'Cargando…' : 'Elige el proveedor'}</option>
                {proveedores.data?.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                <option value={OTRA}>Otra ferretería (escribir el nombre)…</option>
              </select>
              {otra && (
                <input className={`campo ${intento && !proveedorTexto.trim() ? 'border-error' : ''}`} placeholder="Nombre de la ferretería" aria-label="Nombre de la ferretería"
                  value={proveedorTexto} autoFocus disabled={ocupado} onChange={(e) => setProveedorTexto(e.target.value)} />
              )}
            </div>
            <label className="grid gap-1">
              <span className="etiqueta">Fecha de compra</span>
              <input type="date" className="campo" value={fecha} max={hoySV()} disabled={ocupado} onChange={(e) => setFecha(e.target.value)} />
            </label>
          </div>
          <div className="grid gap-1">
            <span className="etiqueta">Recibo</span>
            <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-2">
              <select className="campo" aria-label="Tipo de documento" value={docTipo} disabled={ocupado} onChange={(e) => setDocTipo(e.target.value as Enums['tipo_documento'])}>
                {DOCUMENTOS.map((d) => <option key={d.valor} value={d.valor}>{d.nombre}</option>)}
              </select>
              <input className="campo" aria-label="Número del recibo" placeholder="Número (opcional)" value={docNumero} disabled={ocupado} onChange={(e) => setDocNumero(e.target.value)} />
            </div>
          </div>
          <label className="grid gap-1">
            <span className="etiqueta">Qué se compró y para qué</span>
            <textarea className={`campo min-h-20 ${intento && !motivo.trim() ? 'border-error' : ''}`} placeholder="Ej.: faltaron breakers para terminar el tablero TD-2."
              value={motivo} disabled={ocupado} onChange={(e) => setMotivo(e.target.value)} />
          </label>
        </section>

        <section className="grid content-start gap-3 xl:col-start-1 xl:row-start-2">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-semibold">Materiales comprados</h2>
            {lineas.length > 0 && <span className="text-sm text-tenue">Suma <b className="num text-tinta">{fmtUsd(suma)}</b></span>}
          </div>
          <LineasMaterial
            lineas={lineas}
            cambiar={setLineas}
            mostrarCosto
            deshabilitado={ocupado}
            info={(l) => (subtotal(l) > 0 ? <>subtotal <b className="num text-tinta">{fmtUsd(centavos(subtotal(l)))}</b></> : 'escribe el costo del recibo')}
          />
          <SelectorMaterial materiales={materiales.data!} excluir={new Set(lineas.map((l) => l.material.id))} alElegir={agregarMaterial} />
        </section>

        <div className="grid content-start gap-3 xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <label className="grid gap-1">
            <span className="etiqueta">Total del recibo (USD)</span>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tenue">$</span>
              <input className="campo num pl-6 font-mono" inputMode="decimal" placeholder={suma.toFixed(2)} value={total} disabled={ocupado} onChange={(e) => setTotal(e.target.value)} />
            </div>
            <span className="text-xs text-tenue">Vacío = la suma de los materiales ({fmtUsd(suma)}).</span>
          </label>
          {difiere && <Aviso tipo="alerta">El total ({fmtUsd(totalNum)}) no coincide con la suma de los materiales ({fmtUsd(suma)}). Revisa si el recibo incluye algo más.</Aviso>}
          <CampoFoto etiqueta="Foto del recibo (obligatoria)" foto={foto} cambiar={setFoto} deshabilitado={ocupado} />
          {intento && faltantes.length > 0 && <Aviso tipo="error">Falta: {faltantes.join(', ')}.</Aviso>}
          {error && <Aviso tipo="error">{error}</Aviso>}
          {!enLinea && <Aviso tipo="error">Sin conexión. Cuando vuelva el internet podrás guardar; no se guarda nada en el teléfono.</Aviso>}
          <button type="submit" className="boton-principal w-full py-3" disabled={ocupado || !enLinea}>
            {paso === 'subiendo' ? 'Subiendo foto…' : paso === 'guardando' ? 'Guardando…' : 'Registrar compra urgente'}
          </button>
        </div>
      </div>
    </form>
  );
}
