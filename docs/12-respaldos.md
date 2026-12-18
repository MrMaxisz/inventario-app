# Respaldo semanal de la base de datos y de los archivos

Cada domingo a las 2:30 a. m. (hora de El Salvador), GitHub Actions saca una copia completa de la base de Supabase. La cifra con una frase que solo tú conoces y la guarda 90 días en el propio repositorio, que es privado. El flujo es `.github/workflows/respaldo.yml`.

**Qué incluye la copia:**

- **Esquema:** tablas, funciones, reglas de seguridad y vistas.
- **Datos:** usuarios (con sus contraseñas cifradas por Supabase), proyectos, catálogo, movimientos, requisiciones, compras urgentes, herramientas, solicitudes, bitácora y la lista de archivos de Storage.

**Fotos y documentos:** las fotos de comprobantes y los documentos del expediente viven en Supabase Storage, fuera de la base. Van en un **segundo archivo cifrado**, `respaldo-archivos-AAAA-MM-DD.tar.gz.gpg`, que hace el mismo flujo con `scripts/respaldo-archivos.sh`. Se descargan con una **clave S3 de Storage**: solo abre los archivos, no la base, así que es más limitada que la clave de servicio.

---

## 1. Configurarlo (una sola vez)

Lo haces tú. Yo no escribo contraseñas ni las veo.

1. **Contraseña de la base.** Cuando se creó el proyecto, la contraseña se generó al azar y no se guardó. En Supabase, entra a *Project Settings → Database → Reset database password* y genera una nueva. Guárdala en tu gestor de contraseñas. La app no usa esta contraseña: usa las claves de la API, así que cambiarla no afecta a nadie.
2. **Cadena de conexión.** En el proyecto de Supabase, toca **Connect** y copia la del **Session pooler**: empieza con `postgresql://postgres.<ref>:` y usa el puerto 5432. Se usa el pooler porque GitHub Actions sale por IPv4 y la conexión directa puede ser solo IPv6 (verificar en el panel). Reemplaza `[YOUR-PASSWORD]` por la contraseña del paso 1. Si la contraseña tiene símbolos como `@`, `#`, `/` o `%`, deben ir codificados para URL. Lo más simple es generar una contraseña solo con letras y números.
3. **Frase de cifrado.** Inventa una frase larga, de 20 caracteres o más, y guárdala en tu gestor de contraseñas. **Sin ella, ningún respaldo se puede abrir.** Si la pierdes, los respaldos anteriores quedan inservibles.
4. **Secretos en GitHub.** En el repositorio, entra a *Settings → Secrets and variables → Actions → New repository secret* y crea dos:
   - `SUPABASE_DB_URL`: la cadena del paso 2.
   - `RESPALDO_CLAVE`: la frase del paso 3.
5. **Clave S3 para las fotos y documentos.** En Supabase, entra a *Storage → S3 Configuration*. Copia el **Endpoint** y la **Region**. En *Access keys*, crea una clave nueva con una descripción como «Respaldo GitHub» y copia el *Access key ID* y el *Secret access key*: el secreto se muestra una sola vez. Crea cuatro secretos más en GitHub:
   - `STORAGE_S3_URL`: el endpoint (termina en `/storage/v1/s3`).
   - `STORAGE_S3_REGION`: la región.
   - `STORAGE_S3_KEY_ID` y `STORAGE_S3_SECRET`: la clave.

   Esta clave abre **todos** los archivos sin pasar por los permisos de la app. Solo va en los secretos de GitHub. Si se filtra, bórrala en esa misma pantalla y crea otra. Si no la configuras, el respaldo de la base sigue funcionando y el de archivos solo deja un aviso amarillo.
6. **Primera ejecución a mano.** Entra a *Actions → Respaldo semanal de la base → Run workflow*. Tarda unos minutos. Debe terminar en verde y dejar dos artefactos: `respaldo-inventario-AAAA-MM-DD.tar.gz.gpg` (la base) y `respaldo-archivos-AAAA-MM-DD.tar.gz.gpg` (fotos y documentos). El segundo trabajo compara cuántos archivos descargó con los que registra la base y falla si falta alguno. Las herramientas `aws` y `psql` vienen en las máquinas de GitHub (verificar en la primera ejecución).

Si falla, GitHub te avisa por correo (verificar en tu configuración de notificaciones). El primer paso del flujo dice qué secreto falta o está mal.

## 2. Dónde están los respaldos

En *Actions → Respaldo semanal de la base*, abre una ejecución. Abajo, en **Artifacts**, está el archivo cifrado. Se borran solos a los 90 días, así que siempre hay unas 13 copias semanales. El máximo de días y el espacio para artefactos dependen de tu plan de GitHub: hay que verificarlos en *Settings → Actions*. La copia de la base ocupa poco: con los datos de demostración, unos 70 KB cifrada. La de archivos crece con las fotos (unos 190 KB con las 8 de la demo; en una obra real, muchos MB): revisa el espacio de artefactos de tu plan de GitHub después de unas semanas.

Si quieres guardar una copia por más tiempo, como el cierre de un año, descárgala y guárdala en un lugar seguro. Está cifrada.

## 3. Abrir un respaldo para revisarlo

Necesitas Git para Windows, que ya trae `gpg` y Git Bash.

1. Descarga el artefacto. GitHub lo entrega dentro de un `.zip`; descomprímelo.
2. En Git Bash, desde la carpeta del repositorio:

   ```bash
   bash scripts/restaurar-respaldo.sh ~/Downloads/respaldo-inventario-AAAA-MM-DD.tar.gz.gpg
   ```

   Pide la frase de cifrado, verifica que los archivos estén completos (con sus sumas SHA-256) y los deja en una carpeta con el mismo nombre: `esquema.sql`, `roles.sql`, `datos.sql` e `INFO.txt`.

3. **Borra esa carpeta cuando termines:** tiene datos personales y las contraseñas cifradas de los usuarios. `.gitignore` evita que se suba al repositorio por error.

## 4. Restaurar (si se perdió o se dañó la base)

La restauración se hace en un **proyecto de Supabase nuevo y vacío**. El script se niega a escribir encima de una base que ya tenga datos.

1. Crea un proyecto nuevo en Supabase y copia su cadena del Session pooler, igual que en el paso 1.2.
2. Con Docker abierto, en Git Bash:

   ```bash
   bash scripts/restaurar-respaldo.sh ~/Downloads/respaldo-inventario-AAAA-MM-DD.tar.gz.gpg --restaurar
   ```

   Pide la frase de cifrado, luego la cadena de conexión del proyecto nuevo (no se muestra en pantalla) y que escribas `RESTAURAR`. Restaura el esquema y los datos y muestra los conteos de usuarios, proyectos, movimientos y herramientas.

3. **Marca las migraciones como aplicadas**, para que `supabase db push` no intente crearlas otra vez:

   ```bash
   npx supabase link --project-ref <ref-del-proyecto-nuevo>
   ls supabase/migrations | cut -c1-14 | xargs npx supabase migration repair --status applied --linked
   ```

4. **Configuración de Auth:** aplícala con `npx supabase config push` (registro cerrado, TOTP, *Site URL* y *Redirect URLs*). Publica la Edge Function con `npx supabase functions deploy admin-usuarios`.
5. **Fotos y documentos:** crea una clave S3 en el proyecto nuevo (paso 1.5) y, en Git Bash:

   ```bash
   export STORAGE_S3_URL=... STORAGE_S3_REGION=... STORAGE_S3_KEY_ID=... STORAGE_S3_SECRET=...
   bash scripts/restaurar-archivos.sh ~/Downloads/respaldo-archivos-AAAA-MM-DD.tar.gz.gpg --subir
   ```

   Pide la frase, verifica las sumas y sube los archivos a sus buckets (necesita la CLI de AWS). Sin `--subir`, solo los abre para revisarlos. Borra la clave S3 del proyecto nuevo si no la vas a usar para los respaldos.
6. **Apunta la app al proyecto nuevo:** cambia `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en `.env.nube.local` y en los secretos de GitHub, y publica con `npm run publicar`. Los usuarios entran con la misma contraseña de antes y, si la tenían activa, con su verificación en dos pasos.

**Probado el 05/12/2026 en local:** volcado, cifrado, descifrado con verificación de sumas y restauración en una base vacía. Los conteos coinciden con la original en usuarios, perfiles, proyectos, materiales, movimientos, líneas, saldos, herramientas, solicitudes, bitácora y lista de archivos. El script se negó a restaurar encima de una base con datos y no abrió el archivo con una frase equivocada. **Falta la primera ejecución en GitHub**, que necesita los dos secretos.

**Recomendación:** cada 3 o 6 meses, restaura un respaldo en un proyecto de prueba para confirmar que sirve. Después borra ese proyecto.

**Probado el 18/12/2026 en local** (con la CLI de AWS en Docker): el respaldo de archivos descargó los 8 de la demo (5 fotos y 3 documentos), los cifró y comprobó que se pueden abrir. `restaurar-archivos.sh` verificó las sumas y rechazó una frase equivocada. Sin los secretos S3, el script avisa y no falla. **Falta la primera ejecución en GitHub con los secretos.**
