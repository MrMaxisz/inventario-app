# Inventario por proyecto

Sistema web de inventarios por proyecto para una empresa de ingeniería eléctrica (media y baja tensión). Controla materiales, herramientas, requisiciones, compras urgentes y costos por proyecto. Funciona en celular (como app instalable, PWA) y en PC, siempre en línea.

- **Front:** React + Vite + TypeScript + Tailwind, en Cloudflare Pages.
- **App de Windows:** la misma interfaz empaquetada con Tauri 2 (núcleo en Rust), con instalador `.msi` y `.exe`. Ver [docs/11-app-escritorio.md](docs/11-app-escritorio.md).
- **Datos:** Supabase (PostgreSQL con RLS, Auth, Storage y Realtime).
- **Costo de operación previsto:** USD 0 al mes con los planes gratuitos (verificar límites vigentes).

## Inicio rápido

```bash
npm ci
npm run db:start     # Supabase local con Docker
npm run db:reset     # migraciones + datos ficticios de demo
cp .env.example .env.local   # y pega la API URL y la anon key que imprime db:start
npm run dev
```

Instrucciones completas, usuarios de demo y despliegue: [docs/08-despliegue.md](docs/08-despliegue.md).

Respaldo semanal cifrado de la base y cómo restaurarlo: [docs/12-respaldos.md](docs/12-respaldos.md). Correos en español y SMTP: [docs/13-correos.md](docs/13-correos.md). Pasar a las cuentas de la empresa y a datos reales: [docs/14-cuentas-empresa.md](docs/14-cuentas-empresa.md).

## Estructura

```
docs/                     Etapas del diseño (modelo, permisos, flujos, pantallas, plan, despliegue, guion de demo y pruebas)
supabase/migrations/      Esquema, RLS, funciones de stock, storage y vistas (se aplican en orden)
supabase/functions/       Edge Function admin-usuarios (invitar, desactivar, enviar enlace de contraseña)
supabase/seed/            Datos de demostración ficticios
pruebas/                  Pruebas de la base en un Postgres desechable (npm run db:pruebas)
scripts/                  Utilidades de administración (usuarios y fotos de demo, restaurar un respaldo)
public/                   Íconos de la PWA, _redirects y _headers de Cloudflare Pages
src-tauri/                App de escritorio para Windows (Rust + Tauri 2): comandos, permisos e instalador
src/
  lib/                    Cliente de Supabase, errores, formatos, tiempo real, conexión
  auth/                   Sesión, ingreso, verificación en dos pasos, crear contraseña
  proyectos/              Mis proyectos y permisos del usuario en el proyecto
  layout/                 Menú lateral (PC), barra inferior (celular), aviso sin conexión
  inventario/             Existencias y ficha de material con kardex
  catalogo/               Catálogo común: materiales con presentaciones de compra, proveedores, SKU y precios de lista, unidades
  carga/                  Carga inicial desde Excel: plantilla, vista previa con errores por fila y confirmación
  herramientas/           Herramientas: lista, ficha, solicitudes, entrega y devolución, estado y traslados, historial
  ayuda/                  Guía inicial por rol, preguntas frecuentes, y preguntas y sugerencias del personal (con bandeja del admin)
  inicio/                 Tablero del proyecto: costos contra presupuesto, por atender, últimos movimientos; costo real de entradas estimadas
  registrar/              Formularios de registro (entrada, salida, devolución, traslado, ajuste) y sus piezas
  movimientos/            Historial, detalle con foto, revisión del gerente y reversión
  urgentes/               Compras urgentes: registrar con recibo, confirmar, aprobar o rechazar
  requisiciones/          Requisiciones: borrador, envío, aprobación de Compras, orden de compra y recepción
  reportes/               Existencias, movimientos por fechas, consumo y costos por proyecto; exportar a Excel
  usuarios/               Usuarios (admin): invitar, desactivar, enlaces; equipo del proyecto con rol y 5 permisos
  pwa/                    Instalar la app, aviso de versión nueva
  escritorio/             Puente con la app de Windows: guardar Excel, abrir enlaces, aviso «Archivo guardado»
  ui/                     Piezas comunes (avisos, estados, logo)
```

## Reglas del proyecto

- **Seguridad en la base, no en la pantalla.** Toda regla de permisos vive en RLS y en las funciones SQL; la app solo decide qué botones mostrar.
- **Ningún movimiento se edita ni se borra.** Los errores se corrigen con ajuste o reversión, con motivo.
- **Datos de ejemplo siempre ficticios**, sin el nombre de la empresa cliente.
- **Dependencias con versión fija** (`npm i -E`). Nunca subir `.env.local` ni la clave `service_role`.
