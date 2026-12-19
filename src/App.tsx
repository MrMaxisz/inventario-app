import { createBrowserRouter, isRouteErrorResponse, Link, Navigate, useRouteError } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { IniciarSesion } from './auth/IniciarSesion';
import { RestablecerContrasena } from './auth/RestablecerContrasena';
import { RequiereSesion } from './auth/RequiereSesion';
import { MisProyectos } from './proyectos/MisProyectos';
import { ProyectoLayout } from './layout/ProyectoLayout';
import { Cargando } from './ui/Estados';

function NoEncontrado() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="grid gap-3">
        <h1 className="text-xl font-semibold">Esta página no existe</h1>
        <Link to="/" className="boton">Ir a mis proyectos</Link>
      </div>
    </main>
  );
}

/** Si algo falla al abrir una pantalla (p. ej. se publicó una versión nueva), se ofrece recargar. */
function ErrorDePantalla() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NoEncontrado />;
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="grid max-w-sm gap-3">
        <h1 className="text-xl font-semibold">No se pudo abrir esta pantalla</h1>
        <p className="text-sm text-tenue">Puede que se haya publicado una versión nueva de la app o que se cortara el internet. Recarga para intentarlo de nuevo.</p>
        <button className="boton-principal" onClick={() => window.location.reload()}>Recargar</button>
        <Link to="/" className="boton">Ir a mis proyectos</Link>
      </div>
    </main>
  );
}

// Las pantallas se descargan al abrirlas (carga inicial más liviana en el celular).
const router = createBrowserRouter([
  { path: '/ingresar', element: <IniciarSesion /> },
  { path: '/restablecer', element: <RestablecerContrasena /> },
  {
    element: <RequiereSesion />,
    errorElement: <ErrorDePantalla />,
    // Mientras se descarga la pantalla pedida al abrir la app por un enlace directo.
    hydrateFallbackElement: <Cargando pantallaCompleta />,
    children: [
      { path: '/', element: <MisProyectos /> },
      { path: '/ayuda', lazy: () => import('./ayuda/Ayuda').then((m) => ({ Component: m.Ayuda })) },
      { path: '/obras', lazy: () => import('./proyectos/TodasLasObras').then((m) => ({ Component: m.TodasLasObras })) },
      { path: '/cuenta', lazy: () => import('./cuenta/MiCuenta').then((m) => ({ Component: m.MiCuenta })) },
      { path: '/catalogo', lazy: () => import('./catalogo/Catalogo').then((m) => ({ Component: m.Catalogo })) },
      { path: '/catalogo/materiales/nuevo', lazy: () => import('./catalogo/FichaMaterial').then((m) => ({ Component: m.FichaMaterial })) },
      { path: '/catalogo/materiales/:materialId', lazy: () => import('./catalogo/FichaMaterial').then((m) => ({ Component: m.FichaMaterial })) },
      { path: '/admin/usuarios', lazy: () => import('./usuarios/Usuarios').then((m) => ({ Component: m.Usuarios })) },
      { path: '/admin/usuarios/:usuarioId', lazy: () => import('./usuarios/DetalleUsuario').then((m) => ({ Component: m.DetalleUsuario })) },
      {
        path: '/p/:proyectoId',
        element: <ProyectoLayout />,
        children: [
          { index: true, element: <Navigate to="inicio" replace /> },
          { path: 'inicio', lazy: () => import('./inicio/Inicio').then((m) => ({ Component: m.Inicio })) },
          { path: 'recoger', lazy: () => import('./recepcion/PorRecoger').then((m) => ({ Component: m.PorRecoger })) },
          { path: 'inventario', lazy: () => import('./inventario/Inventario').then((m) => ({ Component: m.Inventario })) },
          { path: 'inventario/:materialId', lazy: () => import('./inventario/Material').then((m) => ({ Component: m.Material })) },
          { path: 'registrar/entrada', lazy: () => import('./registrar/NuevaEntrada').then((m) => ({ Component: m.NuevaEntrada })) },
          { path: 'registrar/salida', lazy: () => import('./registrar/NuevaSalida').then((m) => ({ Component: m.NuevaSalida })) },
          { path: 'registrar/carga-inicial', lazy: () => import('./carga/CargaInicial').then((m) => ({ Component: m.CargaInicial })) },
          { path: 'registrar/compra-urgente', lazy: () => import('./urgentes/NuevaCompraUrgente').then((m) => ({ Component: m.NuevaCompraUrgente })) },
          { path: 'requisiciones', lazy: () => import('./requisiciones/Requisiciones').then((m) => ({ Component: m.Requisiciones })) },
          { path: 'requisiciones/nueva', lazy: () => import('./requisiciones/EditarRequisicion').then((m) => ({ Component: m.EditarRequisicion })) },
          { path: 'requisiciones/:requisicionId', lazy: () => import('./requisiciones/DetalleRequisicion').then((m) => ({ Component: m.DetalleRequisicion })) },
          { path: 'requisiciones/:requisicionId/editar', lazy: () => import('./requisiciones/EditarRequisicion').then((m) => ({ Component: m.EditarRequisicion })) },
          { path: 'conteo', lazy: () => import('./conteo/Conteos').then((m) => ({ Component: m.Conteos })) },
          { path: 'conteo/:conteoId', lazy: () => import('./conteo/DetalleConteo').then((m) => ({ Component: m.DetalleConteo })) },
          { path: 'traslados', lazy: () => import('./traslados/Traslados').then((m) => ({ Component: m.Traslados })) },
          { path: 'traslados/:trasladoId', lazy: () => import('./traslados/DetalleTraslado').then((m) => ({ Component: m.DetalleTraslado })) },
          { path: 'compras-urgentes', lazy: () => import('./urgentes/ComprasUrgentes').then((m) => ({ Component: m.ComprasUrgentes })) },
          { path: 'compras-urgentes/:compraId', lazy: () => import('./urgentes/DetalleCompraUrgente').then((m) => ({ Component: m.DetalleCompraUrgente })) },
          { path: 'movimientos', lazy: () => import('./movimientos/Movimientos').then((m) => ({ Component: m.Movimientos })) },
          { path: 'herramientas', lazy: () => import('./herramientas/Herramientas').then((m) => ({ Component: m.Herramientas })) },
          { path: 'herramientas/nueva', lazy: () => import('./herramientas/FichaHerramienta').then((m) => ({ Component: m.FichaHerramienta })) },
          { path: 'herramientas/:herramientaId', lazy: () => import('./herramientas/FichaHerramienta').then((m) => ({ Component: m.FichaHerramienta })) },
          { path: 'frentes', lazy: () => import('./frentes/Frentes').then((m) => ({ Component: m.Frentes })) },
          { path: 'presupuesto', lazy: () => import('./presupuesto/Presupuesto').then((m) => ({ Component: m.Presupuesto })) },
          { path: 'expediente', lazy: () => import('./expediente/Expediente').then((m) => ({ Component: m.Expediente })) },
          { path: 'cerrar', lazy: () => import('./proyectos/CerrarProyecto').then((m) => ({ Component: m.CerrarProyecto })) },
          { path: 'reportes', lazy: () => import('./reportes/Reportes').then((m) => ({ Component: m.Reportes })) },
          { path: 'equipo', lazy: () => import('./usuarios/Equipo').then((m) => ({ Component: m.Equipo })) },
          { path: 'datos', lazy: () => import('./proyectos/DatosProyecto').then((m) => ({ Component: m.DatosProyecto })) },
          { path: 'movimientos/:movimientoId', lazy: () => import('./movimientos/DetalleMovimiento').then((m) => ({ Component: m.DetalleMovimiento })) },
        ],
      },
    ],
  },
  { path: '*', element: <NoEncontrado /> },
]);

export function App() {
  return <RouterProvider router={router} />;
}
