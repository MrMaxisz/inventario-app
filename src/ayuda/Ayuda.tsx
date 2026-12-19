import { rolEfectivo } from '../proyectos/proyecto';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { supabase, type RolProyecto } from '../lib/supabase';
import { useSesion } from '../auth/sesion';
import { BarraSuperior } from '../layout/BarraSuperior';
import { esEscritorio } from '../escritorio/escritorio';
import { ROLES } from '../usuarios/permisos';
import { Aviso, Pill } from '../ui/Estados';
import { PREGUNTAS, TAREAS } from './contenido';
import { Bandeja, EnviarSugerencia, MisMensajes } from './Sugerencias';
import { useSugerenciasSinResponder } from './sinResponder';

type Pestana = 'guia' | 'preguntas' | 'mensajes' | 'bandeja';

/** Roles de la persona en sus proyectos activos, para resaltar lo que le toca. */
function useMisRoles(usuarioId: string | undefined) {
  return useQuery({
    queryKey: ['mis-roles', usuarioId],
    enabled: !!usuarioId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('proyecto_miembros')
        .select('rol, proyecto:proyectos!proyecto_miembros_proyecto_id_fkey(nombre, estado)')
        .eq('usuario_id', usuarioId!);
      if (error) throw error;
      return data.filter((m) => m.proyecto?.estado === 'activo');
    },
  });
}

export function Ayuda() {
  const { perfil, esInvitado } = useSesion();
  const esAdmin = !!perfil?.es_admin;
  const [params, setParams] = useSearchParams();
  const pedida = params.get('ver') as Pestana | null;
  const pestana: Pestana = pedida && ['guia', 'preguntas', 'mensajes', 'bandeja'].includes(pedida) && (pedida !== 'bandeja' || esAdmin) ? pedida : 'guia';
  const sinResponder = useSugerenciasSinResponder(esAdmin);

  const pestanas: { valor: Pestana; nombre: string; n?: number }[] = [
    { valor: 'guia', nombre: 'Guía inicial' },
    { valor: 'preguntas', nombre: 'Preguntas frecuentes' },
    ...(esInvitado ? [] : [{ valor: 'mensajes' as const, nombre: 'Preguntas y sugerencias' }]),
    ...(esAdmin ? [{ valor: 'bandeja' as const, nombre: 'Bandeja del admin', n: sinResponder.data }] : []),
  ];

  return (
    <div className="min-h-dvh">
      <BarraSuperior />
      <main className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-5 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="grid gap-1">
          <Link to="/" className="text-sm text-tenue hover:text-tinta">← Mis proyectos</Link>
          <h1 className="text-2xl font-bold">Ayuda</h1>
          <p className="text-tenue">Cómo usar la app, respuestas a las dudas más comunes y un espacio para tus preguntas y sugerencias.</p>
        </div>

        <nav className="-mx-4 overflow-x-auto px-4" aria-label="Secciones de ayuda">
          <div className="flex gap-2">
            {pestanas.map((p) => (
              <button key={p.valor} type="button" aria-current={pestana === p.valor ? 'page' : undefined}
                className={`chip ${pestana === p.valor ? 'chip-activo' : ''}`}
                onClick={() => setParams(p.valor === 'guia' ? {} : { ver: p.valor }, { replace: true })}>
                {p.nombre}
                {!!p.n && <span className="ml-1.5 min-w-5 rounded-full bg-alerta px-1.5 text-center text-xs font-bold leading-5 text-white" aria-label={`${p.n} sin responder`}>{p.n}</span>}
              </button>
            ))}
          </div>
        </nav>

        {pestana === 'guia' && <Guia />}
        {pestana === 'preguntas' && <PreguntasFrecuentes />}
        {pestana === 'mensajes' && esInvitado && <Aviso>Entraste como invitado: puedes recorrer y consultar toda la app, pero no registrar ni enviar mensajes. Las tareas de la guía son para el personal de la empresa.</Aviso>}
        {pestana === 'mensajes' && !esInvitado && (
          <>
            <EnviarSugerencia />
            <section className="grid gap-3">
              <h2 className="font-semibold">Mis mensajes</h2>
              <MisMensajes />
            </section>
          </>
        )}
        {pestana === 'bandeja' && esAdmin && <Bandeja />}
      </main>
    </div>
  );
}

const lista = (nombres: string[]) => new Intl.ListFormat('es', { type: 'conjunction' }).format(nombres);

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

function Guia() {
  const { perfil, esInvitado } = useSesion();
  const esAdmin = !!perfil?.es_admin;
  const misRoles = useMisRoles(perfil?.id);
  const roles = new Set<RolProyecto>((misRoles.data ?? []).map((m) => rolEfectivo(m.rol)!));
  // Al invitado no le toca ninguna tarea: solo consulta.
  const meToca = (r: RolProyecto[]) => !esInvitado && (esAdmin || r.length === 0 || r.some((x) => roles.has(x)));
  const escritorio = esEscritorio();

  return (
    <div className="grid gap-6">
      {esInvitado && <Aviso>Entraste como invitado: puedes recorrer y consultar toda la app, pero no registrar ni enviar mensajes. Las tareas de la guía son para el personal de la empresa.</Aviso>}
      <Seccion titulo="Primeros pasos">
        <ol className="tarjeta grid list-decimal gap-2 p-4 pl-9 marker:font-semibold marker:text-tenue">
          <li><b>Entra</b> con tu correo y la contraseña que creaste con el enlace de invitación.</li>
          <li>En <b>Mis proyectos</b>, elige el proyecto en el que vas a trabajar. Solo ves los proyectos donde te asignaron.</li>
          <li>Usa el menú del proyecto: en la computadora está a la izquierda; en el celular, abajo (lo que no cabe está en <b>Más</b>).</li>
          <li>Para registrar algo, toca <b>＋ Registrar</b>. Solo aparecen las acciones que tu rol permite.</li>
          <li>Lo que registras aparece <b>al instante</b> en los celulares y computadoras del resto del equipo.</li>
        </ol>
      </Seccion>

      <Seccion titulo="¿Dónde la puedes usar?">
        <p className="text-sm text-tenue">Es la misma app con el mismo usuario y los mismos datos en los tres lugares. Usa el que te quede más cómodo.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="tarjeta grid content-start gap-1 p-4">
            <p className="font-semibold">En el navegador</p>
            <p className="text-sm text-tenue">En cualquier computadora o celular con Chrome, Edge o Safari. Solo entra a la dirección de la app.</p>
          </div>
          <div className="tarjeta grid content-start gap-1 p-4">
            <p className="font-semibold">En el celular</p>
            <p className="text-sm text-tenue">Instálala como un ícono: en Android toca <b>Instalar</b>; en iPhone, <b>Compartir → Agregar a pantalla de inicio</b>. Sirve para tomar fotos de facturas y recibos.</p>
          </div>
          <div className={`tarjeta grid content-start gap-1 p-4 ${escritorio ? 'border-tinta' : ''}`}>
            <p className="flex flex-wrap items-center gap-2 font-semibold">En la PC con Windows {escritorio && <Pill tipo="ok">La estás usando</Pill>}</p>
            <p className="text-sm text-tenue">El programa «Inventario por proyecto». Guarda los Excel con «Guardar como» y abre las fotos en el navegador. Pídele el instalador al administrador.</p>
          </div>
        </div>
      </Seccion>

      <Seccion titulo="Qué hace cada rol">
        {roles.size > 0 && (
          <ul className="grid gap-1 text-sm">
            {ROLES.filter((r) => roles.has(r.valor)).map((r) => (
              <li key={r.valor}>
                Eres <b>{r.nombre}</b> en {lista((misRoles.data ?? []).filter((m) => m.rol === r.valor).map((m) => `«${m.proyecto?.nombre}»`))}.
              </li>
            ))}
          </ul>
        )}
        <ul className="grid gap-2 sm:grid-cols-2">
          {esAdmin && (
            <li className="tarjeta grid gap-0.5 border-tinta p-3">
              <span className="flex items-center gap-2 font-semibold">Administrador <Pill tipo="ok">Tú</Pill></span>
              <span className="text-sm text-tenue">Invita usuarios, los asigna a proyectos con su rol y permisos, pide material a Compras y responde las preguntas del personal.</span>
            </li>
          )}
          {ROLES.map((r) => (
            <li key={r.valor} className={`tarjeta grid gap-0.5 p-3 ${roles.has(r.valor) ? 'border-tinta' : ''}`}>
              <span className="flex items-center gap-2 font-semibold">{r.nombre} {roles.has(r.valor) && <Pill tipo="ok">Tú</Pill>}</span>
              <span className="text-sm text-tenue">{r.detalle}</span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-tenue">Además del rol, el administrador puede darte permisos: ver costos 🔑, compras urgentes, ajustes y exportar a Excel.</p>
      </Seccion>

      <Seccion titulo="Paso a paso">
        <ul className="grid gap-2">
          {TAREAS.map((t) => (
            <li key={t.id}>
              <details className="tarjeta group p-0">
                <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-semibold">
                  <span aria-hidden="true" className="text-tenue transition-transform group-open:rotate-90 motion-reduce:transition-none">▸</span>
                  <span className="flex-1">{t.titulo}</span>
                  {meToca(t.roles) && <Pill tipo="ok">Te toca</Pill>}
                </summary>
                <div className="grid gap-3 border-t border-linea px-4 pb-4 pt-3">
                  <p className="text-xs font-semibold text-tenue">Quién: {t.quien}</p>
                  <ol className="grid list-decimal gap-1.5 pl-5">
                    {t.pasos.map((p, i) => <li key={i}>{p}</li>)}
                  </ol>
                  {t.nota && <p className="rounded-md bg-suave px-3 py-2 text-sm">{t.nota}</p>}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Seccion>

      <div className="tarjeta flex flex-wrap items-center gap-3 p-4">
        <p className="min-w-0 flex-1 text-sm">¿Te quedó una duda o tienes una idea para mejorar la app?</p>
        <Link to="?ver=preguntas" replace className="boton">Ver preguntas frecuentes</Link>
        {!esInvitado && <Link to="?ver=mensajes" replace className="boton-principal">Enviar una pregunta</Link>}
      </div>
    </div>
  );
}

function PreguntasFrecuentes() {
  const { esInvitado } = useSesion();
  if (esInvitado) return <ListaPreguntas />;
  return (
    <div className="grid gap-3">
      <ListaPreguntas />
      <div className="tarjeta flex flex-wrap items-center gap-3 p-4">
        <p className="min-w-0 flex-1 text-sm">¿No está tu pregunta? Envíala y el administrador te responde.</p>
        <Link to="?ver=mensajes" replace className="boton-principal">Enviar una pregunta</Link>
      </div>
    </div>
  );
}

function ListaPreguntas() {
  return (
    <ul className="grid gap-2">
      {PREGUNTAS.map((p) => (
        <li key={p.pregunta}>
          <details className="tarjeta group p-0">
            <summary className="flex cursor-pointer list-none items-start gap-2 p-4 font-semibold">
              <span aria-hidden="true" className="text-tenue transition-transform group-open:rotate-90 motion-reduce:transition-none">▸</span>
              <span className="flex-1">{p.pregunta}</span>
            </summary>
            <p className="border-t border-linea px-4 pb-4 pt-3 text-sm">{p.respuesta}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}
