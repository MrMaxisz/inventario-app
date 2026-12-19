# Pasar el sistema a las cuentas de la empresa

Hoy todo está a tu nombre: el repositorio de GitHub, el proyecto de Supabase y el de Cloudflare Pages. Fue el supuesto de la Etapa 1, para poder hacer la demo. Antes de usarlo con datos reales conviene que las cuentas sean **de la empresa**, para que no dependan de una persona.

Las cuentas las crea la empresa: yo no creo cuentas ni escribo contraseñas. Esta guía dice qué crear, en qué orden y qué hacer después. Los planes, precios y límites de cada servicio cambian: hay que verificarlos en su sitio antes de decidir.

---

## 1. Qué hay hoy

| Servicio | Qué es | Dónde se usa |
|---|---|---|
| GitHub | Repositorio privado `inventario-app` en tu cuenta | Código, PR, anti-pausa, respaldo semanal e instalador de Windows (GitHub Actions) |
| Supabase | Organización en plan gratuito con el proyecto `inventario-demo` | Base de datos, usuarios, fotos y función `admin-usuarios` |
| Cloudflare | Proyecto de Pages `inventario-demo` (`inventario-demo-f5c.pages.dev`) | La app web; se publica con `npm run publicar` |

El proyecto de Supabase tiene **datos y usuarios ficticios**. Sirve para capacitar, no para trabajar.

## 2. Qué recomiendo

| Servicio | Recomendación | Por qué |
|---|---|---|
| GitHub | **Transferir** el repositorio a una organización de la empresa | Conserva el historial, los PR y los flujos. Después de transferirlo, revisa que sigan los secretos y la variable `URL_WEB` (verificar) y crea los que falten. |
| Supabase | Proyecto **nuevo** en una organización de la empresa, solo para datos reales | Arranca limpio, sin usuarios ni datos ficticios. Supabase permite transferir proyectos entre organizaciones (verificar), pero se llevaría la demo. El proyecto de demo se puede dejar para capacitar o eliminarlo después. |
| Cloudflare | Proyecto de Pages **nuevo** en la cuenta de la empresa, con dominio propio (por ejemplo `inventario.<dominio>`) | No hay forma conocida de mover un proyecto de Pages entre cuentas (verificar). Con el dominio de la empresa, la dirección no cambia aunque cambie la cuenta. |

## 3. Lo que la empresa debe crear o decidir

- [ ] **Una cuenta de correo de la empresa** para los servicios (por ejemplo `sistemas@<dominio>`), con su contraseña en un gestor de contraseñas. Si se puede, que tenga acceso más de una persona.
- [ ] **Organización de GitHub** de la empresa, con verificación en dos pasos. Te invita como dueño o administrador mientras dure el traspaso.
- [ ] **Organización de Supabase** de la empresa, con verificación en dos pasos y el plan que decidan (verificar límites y precios: el plan gratuito pausa los proyectos inactivos y tiene límites de base, fotos y correos). Te invita como miembro.
- [ ] **Cuenta de Cloudflare** de la empresa, con verificación en dos pasos. Te invita como miembro con permiso para Pages.
- [ ] **Dominio** para la app (por ejemplo `inventario.<dominio>`) y quién maneja su DNS.
- [ ] **SMTP de la empresa** para los correos (ver `13-correos.md`).
- [ ] **Quién será el administrador** del sistema: su nombre y correo.
- [ ] **Región de Supabase:** la más cercana a El Salvador entre las que ofrezca (verificar).

## 4. Pasos, en orden

### A. GitHub

1. En el repositorio: *Settings → General → Danger zone → Transfer ownership*. Elige la organización de la empresa.
2. En la carpeta del proyecto, actualiza la dirección del repositorio: `git remote set-url origin https://github.com/<organizacion>/inventario-app.git`.
3. Revisa *Settings → Secrets and variables → Actions*. Más abajo se reemplazan los valores con los del proyecto nuevo.

### B. Supabase (proyecto nuevo)

1. En la organización de la empresa, crea el proyecto y guarda la contraseña de la base en el gestor de contraseñas.
2. En la carpeta del proyecto:

   ```powershell
   npx supabase login
   npx supabase link --project-ref <ref-nuevo>
   npx supabase db push
   npx supabase functions deploy admin-usuarios
   ```

3. En `supabase/config.toml`, copia el bloque `[remotes.nube]` como `[remotes.empresa]`. Pon el `project_id` nuevo y la dirección de la app en `site_url` y `additional_redirect_urls`. Luego aplica la configuración de Auth (registro cerrado, verificación en dos pasos y direcciones). Responde `y` a Auth y revisa cada uno de los demás servicios antes de aceptarlo:

   ```powershell
   npx supabase config push
   ```

   Con el SMTP ya configurado, el mismo comando sube también los correos en español (`13-correos.md`).

4. **Primer administrador.**
   - Invítalo en *Authentication → Users → Invite user*. Le llega el correo y crea su contraseña.
   - En el *SQL Editor* corre esto, con su correo:

     ```sql
     update public.perfiles set es_admin = true where correo = '<correo-del-administrador>';
     ```

   - Él activa la verificación en dos pasos en **Mi cuenta**.
   - De ahí en adelante, los demás usuarios se invitan desde la app, en **Usuarios**.

### C. Cloudflare Pages

1. `npx wrangler@4 logout` y `npx wrangler@4 login` con la cuenta de la empresa.
2. Desde una carpeta vacía: `npx wrangler@4 pages project create <nombre> --production-branch main --force`.
3. En `.env.nube.local` (no se sube al repositorio) pon la URL y la clave pública del proyecto nuevo de Supabase, y el nombre del proyecto de Pages:

   ```
   VITE_SUPABASE_URL=https://<ref-nuevo>.supabase.co
   VITE_SUPABASE_ANON_KEY=<clave pública anon>
   VITE_URL_WEB=https://inventario.<dominio>
   PAGES_PROYECTO=<nombre>
   ```

4. Primero revisa a dónde va a publicar con `npm run publicar -- --simular`, que no compila ni sube nada. Después, `npm run publicar`.
5. En el proyecto de Pages: *Custom domains → inventario.<dominio>*. Quien maneja el DNS agrega el registro que pida Cloudflare.
6. Revisa que esa dirección esté en *Site URL* y *Redirect URLs* de Supabase (paso B.3).

### D. GitHub Actions con el proyecto nuevo

En *Settings → Secrets and variables → Actions* del repositorio transferido:

- `SUPABASE_URL` y `SUPABASE_ANON_KEY`: los del proyecto nuevo. Los usan la anti-pausa y el instalador.
- `SUPABASE_DB_URL`: la cadena del Session pooler del proyecto nuevo. `RESPALDO_CLAVE`: una frase nueva, guardada en el gestor de contraseñas de la empresa (`12-respaldos.md`).
- Variable `URL_WEB`: la dirección nueva de la app.

Corre a mano **Anti-pausa**, **Respaldo semanal** e **Instalador de escritorio** para comprobar que todo funciona.

### E. App de Windows

El instalador lleva dentro la dirección del proyecto de Supabase. Hay que generar uno nuevo (paso D o `npm run escritorio:build` con el `.env.nube.local` nuevo) e instalarlo en las computadoras. El instalador viejo seguiría apuntando a la demo.

### F. Datos reales

1. **Catálogo:** materiales, unidades y proveedores en **Catálogo**. También se pueden traer en la carga inicial desde Excel.
2. **Proyectos y equipos:** los crea el administrador y asigna a cada persona su rol y permisos.
3. **Usuarios:** **Usuarios → Invitar persona**. Sin SMTP, elige «Te doy un enlace» y mándalo por WhatsApp o Teams; cada quien crea su contraseña con ese enlace.
4. **Inventario inicial** de cada obra: **＋ Registrar → Carga inicial desde Excel**.
5. **Herramientas:** alta en cada proyecto.

### G. Al terminar

- [ ] Quitar tus accesos personales cuando la empresa lo decida y dejar al menos dos personas de la empresa como dueñas de cada cuenta.
- [ ] Decidir qué hacer con el proyecto de demo: dejarlo para capacitar (la anti-pausa del repositorio ya no lo mantiene activo) o eliminarlo. Eliminar es definitivo.
- [ ] Guardar en el gestor de contraseñas de la empresa: contraseña de la base, frase de respaldos, accesos a las cuentas y datos del SMTP.

## 5. Qué ya está preparado en el código

- **`npm run publicar`** lee el proyecto de Pages de `PAGES_PROYECTO` (`.env.nube.local`). Si no está, publica en el de la demo.
- **`supabase/config.toml`** admite varios proyectos en la nube con bloques `[remotes.<nombre>]`. `config push` usa el bloque del proyecto vinculado.
- **Ningún nombre ni dirección de la cuenta personal** está fijo en el código de la app. La URL de Supabase, la clave pública y la dirección web vienen de variables de entorno.
- **La app de Windows** acepta cualquier proyecto `*.supabase.co`, así que no hay que cambiar su configuración de seguridad.
