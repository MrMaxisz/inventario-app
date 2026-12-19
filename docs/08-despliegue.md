# Etapa 8 · Instalación y despliegue

Hay dos entornos:

- **Local:** tu computadora con Docker. Sirve para desarrollar y probar.
- **Nube:** Supabase y Cloudflare Pages en planes gratuitos. Sirve para la demo.

Los límites y condiciones de los planes gratuitos cambian, así que hay que verificarlos al crear cada cuenta.

> **Seguridad:** la app solo usa la clave **pública** de Supabase (anon o publishable). La clave `service_role` nunca va en la app, en el repositorio ni en Cloudflare; solo se usa en tu computadora para scripts de administración y en la Edge Function, como secreto.

---

## 1. Entorno local

**Requisitos:** Node 22 o superior, Docker Desktop encendido y Git.

```bash
npm ci                 # instala dependencias (versiones fijas)
npm run db:start       # levanta Supabase local en Docker (la primera vez descarga ~2 GB)
npm run db:reset       # aplica todas las migraciones y carga los datos ficticios de demo
npm run db:tipos       # genera los tipos de TypeScript a partir de la base
npm run db:fotos-demo  # sube la imagen «COMPROBANTE FICTICIO» a las fotos de los datos de demo
```

Después de cada `npm run db:reset`, vuelve a correr `npm run db:fotos-demo`: el reinicio borra el registro de las fotos.

`npm run db:start` imprime la `API URL` y la `anon key`. Copia `.env.example` como `.env.local` y pega esos dos valores. Después:

```bash
npm run dev            # abre http://localhost:5173
```

**Probar la nube desde tu computadora** (sin Cloudflare): crea `.env.nube.local` con la URL y la clave pública del proyecto en la nube (no se sube al repo) y corre `npx vite --mode nube --port 5175`.

**Usuarios de demo locales** (todos ficticios, contraseña en `supabase/seed/01_usuarios_local.sql`):

| Correo | Qué muestra |
|---|---|
| `admin@demo.test` | Administrador: ve los 3 proyectos y costos |
| `compras@demo.test` | Compras: aprueba requisiciones, ve costos |
| `gerente@demo.test` | Gerente: costos, revisión de entradas, archivar |
| `bodega@demo.test` | Bodeguero en A y C; **solo lectura en B** (otro rol en otro proyecto) |
| `residente@demo.test` | Residente en A; hace de bodeguero en B |
| `tecnico@demo.test` | Técnico: ve cantidades pero no montos |
| `lectura@demo.test` | Solo lectura |

**Otros comandos:**

- **Correos de prueba** (invitaciones, restablecer contraseña): en local no salen a internet; se ven en Mailpit, en `http://127.0.0.1:54324`.
- **Edge Function en local:** `npm run db:start` ya sirve `admin-usuarios` en `http://127.0.0.1:54321/functions/v1/admin-usuarios`. En Windows, si cambias su código, reinicia el contenedor para que lo tome: `docker restart supabase_edge_runtime_inventario-app`. Si la carpeta `supabase/functions` es nueva, hace falta `npm run db:stop` y `npm run db:start` (los datos se conservan).
- **Pruebas de la base** sin Supabase (Postgres desechable): `npm run db:pruebas`.
- **Detener:** `npm run db:stop`.

---

## 2. Supabase en la nube (plan gratuito)

1. **Crear el proyecto.** En supabase.com, crea una organización y un proyecto. Elige la región más cercana a El Salvador entre las que ofrezca (verificar) y guarda la contraseña de la base en tu gestor de contraseñas.
2. **Aplicar las migraciones** desde tu computadora:
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-del-proyecto>
   npx supabase db push            # aplica supabase/migrations/*.sql
   ```
3. **Configurar Auth** en *Authentication*:
   - **Sign In / Providers → Email:** apaga «Allow new users to sign up». Sin registro abierto, solo entra quien invita el administrador.
   - **URL Configuration:** en *Site URL* pon la dirección de Cloudflare Pages (paso 3). En *Redirect URLs* agrega `https://<tu-sitio>.pages.dev/**` y, cuando exista, `https://inventario.<dominio-de-la-empresa>/**`.
   - **Multi-Factor:** activa TOTP (app autenticadora).
   - **SMTP:** para la demo basta el correo integrado, que envía pocos correos por hora (verificar). Para producción, configura el SMTP de la empresa.
4. **Crear los usuarios de demo y cargar los datos ficticios.** Lo más simple es el script de PowerShell, que hace todo y no muestra ninguna clave:
   ```powershell
   pwsh -File scripts\cargar-demo-nube.ps1            # primera vez: pide la contraseña de demo
   pwsh -File scripts\cargar-demo-nube.ps1 -Recargar  # después de un ensayo: vuelve a los datos iniciales
   ```
   Crea los 7 usuarios, carga `02_datos_demo.sql`, sube las fotos y guarda los dos secretos de GitHub de la sección 5. `-Recargar` borra los datos de demo con `supabase/seed/00_vaciar_demo.sql`, conserva usuarios y contraseña, y los vuelve a cargar. No usa `supabase db reset --linked`, que correría también `01_usuarios_local.sql` con la contraseña local.

   Paso a paso, si prefieres hacerlo a mano:
   ```bash
   SUPABASE_URL=https://<ref>.supabase.co \
   SUPABASE_SERVICE_ROLE_KEY=<service_role> \
   DEMO_PASSWORD='<clave-larga-solo-para-la-demo>' \
   node scripts/crear-usuarios-demo.mjs
   ```
   Después, en *SQL Editor*, pega y ejecuta todo `supabase/seed/02_datos_demo.sql`. También puedes usar `psql` con la cadena de conexión del proyecto.
   Por último, sube las fotos de relleno de los comprobantes de demo:
   ```bash
   SUPABASE_URL=https://<ref>.supabase.co \
   SUPABASE_SERVICE_ROLE_KEY=<service_role> \
   node scripts/subir-fotos-demo.mjs
   ```
5. **Verificar:** en *Table Editor* debe haber 3 proyectos. En *Storage*, el bucket privado `comprobantes`.
6. **Publicar la Edge Function `admin-usuarios`** (invitar, desactivar y enviar enlaces desde la app):
   ```bash
   npx supabase functions deploy admin-usuarios
   npx supabase functions deploy ubicacion-mapa
   ```
   No hay que copiar ninguna clave: Supabase le da a cada función `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` como variables del servidor (verificado el 02/12/2026 con `npx supabase secrets list`). La clave `service_role` nunca sale de ahí. La función primero pregunta a la base, con el token de quien llama, si es administrador (`soy_admin`, que respeta la regla de 2FA), y solo entonces usa esa clave.

7. **Solo en la demo: acceso de invitado.** El botón «Entrar como invitado (solo lectura)» usa la Edge Function `entrar-invitado`, que crea un usuario temporal de solo lectura (se borra a las 24 horas, máximo 30 nuevos por hora):
   ```bash
   npx supabase functions deploy entrar-invitado --no-verify-jwt
   npx supabase secrets set INVITADO_HABILITADO=true
   ```
   Y en `.env.nube.local`: `VITE_DEMO=true` (muestra el aviso de datos ficticios y el botón). **En producción no hagas este paso**: sin el secreto, la función responde que el acceso de invitado no está habilitado. No se usa el ingreso anónimo de Supabase porque exige abrir el registro público.

> **Administradores y 2FA:** desde el 10/12/2026 la verificación en dos pasos es obligatoria para administrar. Un admin sin ella ve primero la pantalla para activarla. Si un admin pierde el celular, otro admin (o quien tenga acceso al panel) le quita el factor en *Authentication → Users* y el admin la vuelve a activar al entrar.

> **Primer administrador real (producción):** invita a la persona desde *Authentication → Users → Invite*. Luego, en *SQL Editor*, ejecuta `update perfiles set es_admin = true where correo = '<su correo>';`. Desde ahí, el admin invita a los demás desde la app.

---

## 3. Cloudflare Pages (plan gratuito)

**La demo está publicada en `https://inventario-demo-f5c.pages.dev`** (proyecto de Pages `inventario-demo`, creado el 02/12/2026). Cloudflare agregó «-f5c» porque el nombre solo ya estaba ocupado.

**Publicar una versión nueva** desde tu computadora:

```powershell
npm run publicar
```

Compila con `.env.nube.local` (URL y clave pública del proyecto en la nube; no se sube al repo) y sube `dist` con Wrangler al proyecto de Pages de `PAGES_PROYECTO` (si falta, al de la demo). Para pasar a las cuentas de la empresa, ver `14-cuentas-empresa.md`. Necesita `npx wrangler@4 login` una vez. Los teléfonos verán «Hay una versión nueva de la app». Un push a GitHub **no** publica solo.

**Cómo se hizo** (por si hay que repetirlo en otra cuenta):

1. `npx wrangler@4 login` y autorizar en el navegador.
2. Desde una carpeta vacía: `npx wrangler@4 pages project create inventario-demo --production-branch main --force`. Sin `--force`, Wrangler intenta crear un Worker en lugar de un proyecto de Pages y modifica `vite.config.ts` y `package.json`. Si pasa, hay que revertir esos cambios.
3. `npm run publicar`.
4. En `supabase/config.toml`, el bloque `[remotes.nube]` lleva *Site URL* y *Redirect URLs* con esa dirección. Se aplica con `npx supabase config push`, que solo toca el proyecto de la nube.

**Alternativa con publicación automática:** en Cloudflare, *Workers & Pages → Create → Pages → Connect to Git*, con build `npm ci && npm run build`, salida `dist` y las variables `NODE_VERSION = 22`, `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Así cada push a `main` publica. Requiere autorizar a Cloudflare en tu GitHub.

**Archivos que ya están en el repo:**

- `public/_redirects`: hace que las rutas de la app (`/p/...`) funcionen al recargar.
- `public/_headers`: cabeceras de seguridad y caché de los archivos.

**Dominio de la empresa (después):** en el proyecto de Pages, *Custom domains → inventario.<dominio>*. Luego agrega esa URL en *Redirect URLs* de Supabase. No hay que cambiar código.

---

## 4. Instalar en el teléfono (PWA)

- **iPhone:** abre la dirección en **Safari** → botón Compartir → «Agregar a pantalla de inicio».
- **Android:** abre la dirección en **Chrome** → menú ⋮ → «Instalar app» o «Agregar a la pantalla principal».

En «Mis proyectos» la app ofrece instalarse: en Chrome o Edge con un botón «Instalar»; en iPhone explica los pasos de Safari. Si la persona toca «Ahora no», no vuelve a aparecer en ese dispositivo.

La app instalada necesita internet para registrar. Sin señal abre igual (los archivos de la app quedan guardados), muestra «Sin conexión» y no guarda datos en el teléfono; al volver la señal carga sola.

**Versiones nuevas:** cuando publicas, la app no se recarga sola, porque alguien puede estar a mitad de una entrada. Muestra «Hay una versión nueva de la app» con el botón «Actualizar». Revisa si hay versión nueva al abrir y cada hora.

**Para probar la PWA en local** hay que usar la versión compilada (`npm run build` y `npm run preview`, en `http://localhost:4173`): con `npm run dev` no se registra el service worker.

**Tiempo real:** inventario, movimientos, requisiciones, compras urgentes, inicio y reportes se actualizan solos. Si el admin cambia el rol o los permisos de alguien (migración 8), su app se actualiza al instante; por ejemplo, al quitarle «ver costos» los montos desaparecen sin recargar.

---

## 5. Anti-pausa (GitHub Actions)

`.github/workflows/anti-pausa.yml` llama cada 3 días a la función `latido()` (migración 6), para que el plan gratuito no pause el proyecto por inactividad. Hay que verificar el plazo vigente de pausa.

Al subir el repo a GitHub, agrega estos secretos en *Settings → Secrets and variables → Actions*:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`: la clave pública.

Para probarla, ejecútala a mano desde *Actions → Anti-pausa de Supabase → Run workflow*. Si Supabase no responde, reintenta 3 veces y luego marca la ejecución como fallida; GitHub avisa por correo de las tareas programadas que fallan (verificar en tu configuración de notificaciones).

Dos cosas a verificar cuando exista el repositorio: el plazo de inactividad tras el cual Supabase pausa un proyecto gratuito (la tarea cada 3 días deja margen) y si GitHub desactiva tareas programadas en repositorios sin actividad.

## 6. Pendiente de módulos siguientes

- **Verificación en dos pasos en la nube:** en *Authentication → Multi-Factor*, confirmar que la app autenticadora (TOTP) esté habilitada para inscribir y verificar (verificar en el panel; en local está activa en `supabase/config.toml`). Opcional: activar que cambiar la contraseña exija la actual o una sesión reciente, si el panel lo ofrece (verificar).
- **Celular perdido de alguien con 2FA:** el administrador quita el factor en *Authentication → Users → (persona) → Multi-Factor* del panel de Supabase. La app no lo hace porque necesitaría la clave de servicio.

- **Respaldo semanal:** listo en `.github/workflows/respaldo.yml`. Falta crear los secretos `SUPABASE_DB_URL` y `RESPALDO_CLAVE` y correrlo una vez a mano. Pasos completos y restauración en `12-respaldos.md`.
- **Correos de Auth en español:** listos en `supabase/templates/` y en `config.toml`. En la nube **no se pueden aplicar hasta configurar el SMTP de la empresa**: el plan gratuito no permite plantillas propias con el correo incluido (confirmado el 05/12/2026). Después se aplican con `npx supabase config push`, respondiendo `y` solo a Auth. Todo está en `13-correos.md`.

## App con datos reales (desde el 18/12/2026)

Además de la demo hay un proyecto **solo para datos reales**:

| | Demo (capacitar) | Real (trabajar) |
|---|---|---|
| Supabase | `xzangbrqytvnqrahpdmq` (`[remotes.nube]`) | `jriltvvttggomxpesmln` (`[remotes.real]`), región us-west-2 |
| Pages | `inventario-demo-f5c.pages.dev` | `inventario-obras.pages.dev` |
| Variables | `.env.nube.local` | `.env.real.local` (no se sube al repositorio) |
| Publicar | `npm run publicar` | `npm run publicar:real` |

La carpeta queda **vinculada a la demo**. Para llevar una migración nueva al proyecto real:

```powershell
npx supabase link --project-ref jriltvvttggomxpesmln
npx supabase db push --linked
npx supabase link --project-ref xzangbrqytvnqrahpdmq
```

Si cambia la función `admin-usuarios`: `npx supabase functions deploy admin-usuarios --project-ref jriltvvttggomxpesmln` (igual con `ubicacion-mapa`, que lee los enlaces cortos de Google Maps).

**Correos:** con el plan gratuito y el correo incluido de Supabase no se pueden cambiar las plantillas, así que las invitaciones salen en inglés y con un límite bajo por hora (verificar). Al configurar el SMTP (`13-correos.md`) se suben las plantillas en español con `npx supabase config push --project-ref jriltvvttggomxpesmln`. Hasta entonces, ese comando falla en las plantillas: para cambiar solo lo demás de Auth hay que usar una copia de `config.toml` sin las secciones `auth.email.template` ni `auth.email.notification` (con `--workdir`). Tampoco se aplicaron los cambios de pooler ni de storage vector.

**Primer administrador:** se invitó por la API de Auth y se marcó `es_admin` el 18/12/2026. Los demás se invitan desde la app, en **Usuarios**.
