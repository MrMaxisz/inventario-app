# Respaldo semanal de la base de datos

Cada domingo a las 2:30 a. m. (hora de El Salvador), GitHub Actions saca una copia completa de la base de Supabase. La cifra con una frase que solo tú conoces y la guarda 90 días en el propio repositorio, que es privado. El flujo es `.github/workflows/respaldo.yml`.

**Qué incluye la copia:**

- **Esquema:** tablas, funciones, reglas de seguridad y vistas.
- **Datos:** usuarios (con sus contraseñas cifradas por Supabase), proyectos, catálogo, movimientos, requisiciones, compras urgentes, herramientas, solicitudes, bitácora y la lista de archivos de Storage.

**Qué no incluye:** las **fotos de comprobantes**. Viven en Supabase Storage, fuera de la base. La base solo guarda su ruta. Ver «Pendiente» al final.

---

## 1. Configurarlo (una sola vez)

Lo haces tú. Yo no escribo contraseñas ni las veo.

1. **Contraseña de la base.** Cuando se creó el proyecto, la contraseña se generó al azar y no se guardó. En Supabase, entra a *Project Settings → Database → Reset database password* y genera una nueva. Guárdala en tu gestor de contraseñas. La app no usa esta contraseña: usa las claves de la API, así que cambiarla no afecta a nadie.
2. **Cadena de conexión.** En el proyecto de Supabase, toca **Connect** y copia la del **Session pooler**: empieza con `postgresql://postgres.<ref>:` y usa el puerto 5432. Se usa el pooler porque GitHub Actions sale por IPv4 y la conexión directa puede ser solo IPv6 (verificar en el panel). Reemplaza `[YOUR-PASSWORD]` por la contraseña del paso 1. Si la contraseña tiene símbolos como `@`, `#`, `/` o `%`, deben ir codificados para URL. Lo más simple es generar una contraseña solo con letras y números.
3. **Frase de cifrado.** Inventa una frase larga, de 20 caracteres o más, y guárdala en tu gestor de contraseñas. **Sin ella, ningún respaldo se puede abrir.** Si la pierdes, los respaldos anteriores quedan inservibles.
4. **Secretos en GitHub.** En el repositorio, entra a *Settings → Secrets and variables → Actions → New repository secret* y crea dos:
   - `SUPABASE_DB_URL`: la cadena del paso 2.
   - `RESPALDO_CLAVE`: la frase del paso 3.
5. **Primera ejecución a mano.** Entra a *Actions → Respaldo semanal de la base → Run workflow*. Tarda unos minutos. Debe terminar en verde y dejar un artefacto llamado `respaldo-inventario-AAAA-MM-DD.tar.gz.gpg`.

Si falla, GitHub te avisa por correo (verificar en tu configuración de notificaciones). El primer paso del flujo dice qué secreto falta o está mal.

## 2. Dónde están los respaldos

En *Actions → Respaldo semanal de la base*, abre una ejecución. Abajo, en **Artifacts**, está el archivo cifrado. Se borran solos a los 90 días, así que siempre hay unas 13 copias semanales. El máximo de días y el espacio para artefactos dependen de tu plan de GitHub: hay que verificarlos en *Settings → Actions*. Cada copia ocupa poco: con los datos de demostración, unos 70 KB cifrada.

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
5. **Fotos de comprobantes:** súbelas otra vez si tienes su respaldo (ver «Pendiente»). Sin ellas, los movimientos se ven igual, pero sin foto.
6. **Apunta la app al proyecto nuevo:** cambia `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en `.env.nube.local` y en los secretos de GitHub, y publica con `npm run publicar`. Los usuarios entran con la misma contraseña de antes y, si la tenían activa, con su verificación en dos pasos.

**Probado el 05/12/2026 en local:** volcado, cifrado, descifrado con verificación de sumas y restauración en una base vacía. Los conteos coinciden con la original en usuarios, perfiles, proyectos, materiales, movimientos, líneas, saldos, herramientas, solicitudes, bitácora y lista de archivos. El script se negó a restaurar encima de una base con datos y no abrió el archivo con una frase equivocada. **Falta la primera ejecución en GitHub**, que necesita los dos secretos.

**Recomendación:** cada 3 o 6 meses, restaura un respaldo en un proyecto de prueba para confirmar que sirve. Después borra ese proyecto.

## Pendiente

- **Fotos de comprobantes.** Respaldarlas requiere leer Storage con la clave de servicio (`service_role`), que no debe salir de Supabase ni guardarse sin cuidado. Opciones para decidir: un respaldo manual mensual desde el panel, o un flujo aparte con la clave de servicio como secreto de GitHub. Las fotos pesan más que la base: hay que verificar el espacio de artefactos del plan de GitHub.
