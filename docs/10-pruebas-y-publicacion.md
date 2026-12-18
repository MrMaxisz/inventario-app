# Pruebas en dispositivos y publicación de la demo

La app ya se probó en local: navegador de PC con tamaños de celular, tablet y PC, la versión instalable (service worker), sin conexión simulada y el guion completo con tres sesiones a la vez. Falta lo que solo se prueba **con la app publicada y en teléfonos reales**: cámara, instalación, iPhone y datos móviles.

---

## 1. Qué necesito de ti para publicar

1. **Cuentas** (supuesto de la Etapa 1: van a tu nombre). Las creas tú; yo no creo cuentas ni escribo contraseñas:
   - GitHub, con el repositorio **privado**.
   - Supabase, plan gratuito.
   - Cloudflare, plan gratuito.
2. **Fecha tentativa de la demo.** Los datos de demo usan fechas relativas («últimos 7 días»), así que conviene cargarlos pocos días antes.
3. **Teléfonos para probar:** un iPhone (Safari) y un Android (Chrome), además de la PC donde se proyectará.
4. **Una contraseña de demo** larga, guardada en tu gestor de contraseñas, que solo se usa para los usuarios ficticios.

## 2. Pasos de publicación (detalle en `08-despliegue.md`)

- [x] Supabase: proyecto `inventario-demo` (organización en plan Free con límite de gasto, región us-east-1) → `supabase link` → `supabase db push` (8 migraciones). Hecho el 02/12/2026. La contraseña de la base se generó al azar y no se guardó: si hace falta, se cambia en *Project Settings → Database*.
- [x] Supabase Auth: registro abierto **apagado** y TOTP activado (`supabase config push`, solo Auth).
- [x] Supabase Auth: *Site URL* y *Redirect URLs* con `https://inventario-demo-f5c.pages.dev` (bloque `[remotes.nube]` de `config.toml`).
- [x] Usuarios, datos, fotos y secretos de GitHub con `pwsh -File scripts\cargar-demo-nube.ps1` (lo corres tú: pide la contraseña de demo).
- [x] Edge Function `admin-usuarios` publicada. Supabase le da `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` (verificado con `supabase secrets list`).
- [x] Cloudflare Pages: publicada en `https://inventario-demo-f5c.pages.dev` con `npm run publicar` (subida directa con Wrangler; un push no publica solo).
- [x] GitHub: secretos `SUPABASE_URL` y `SUPABASE_ANON_KEY`; **Anti-pausa de Supabase** ejecutada a mano el 02/12/2026 y respondió `true`.
- [ ] Prueba rápida en la PC: ingresar con cada rol y abrir Inicio, Inventario, Reportes y Equipo. (02/12/2026: el admin ingresó bien desde la app local conectada a la nube; faltan los otros roles y la app publicada.)
- [x] Aplicar en la nube la migración de preguntas y sugerencias (`20261203000100_sugerencias.sql`) con `npx supabase db push --linked` y publicar la web con `npm run publicar`.
- [ ] **Cuentas de la empresa:** la empresa crea sus cuentas de GitHub, Supabase y Cloudflare; después se siguen los pasos de `14-cuentas-empresa.md`.
- [ ] **SMTP de la empresa:** pedir servidor, puerto, usuario, contraseña y remitente, y configurarlo en el panel. Después, `npx supabase config push` (`y` solo a Auth) para los correos en español; sin SMTP, Supabase no lo permite en el plan gratuito (`13-correos.md`).
- [ ] **Respaldo semanal:** crear la contraseña de la base y los secretos `SUPABASE_DB_URL` y `RESPALDO_CLAVE`, y correr *Respaldo semanal de la base* a mano una vez (pasos en `12-respaldos.md`).
- [x] **Recargar datos antes de la demo:** `pwsh -File scripts\cargar-demo-nube.ps1 -Recargar`. Borra y vuelve a cargar solo los datos de demo; conserva usuarios, contraseña y fotos. Probado en local y en la nube (02/12/2026).

## 3. Pruebas en dispositivos

Marca ✅, ❌ (con una nota de qué pasó) o «—» si no aplica.

| # | Prueba | iPhone (Safari / app instalada) | Android (Chrome / app instalada) | PC (Chrome o Edge) |
|---|---|---|---|---|
| 1 | Ingresar con correo y contraseña | | | |
| 2 | «Instala la app»: en Android el botón **Instalar**, en iPhone las instrucciones de Safari | | | |
| 3 | Abrir desde el ícono: sin barra del navegador y sin quedar bajo el notch o la barra de estado | | | |
| 4 | La sesión sigue al cerrar y volver a abrir la app | | | |
| 5 | **Foto con la cámara** en una entrada (se ve en el detalle) | | | |
| 6 | Foto desde la galería en una compra urgente | | | |
| 7 | Al escribir cantidades sale el teclado numérico | | | |
| 8 | Tiempo real: otro dispositivo registra y aquí aparece sin recargar | | | |
| 9 | Modo avión: abre, dice «Sin conexión» y no deja registrar | | | |
| 10 | Al volver la señal carga solo | | | |
| 11 | Con datos móviles (no Wi-Fi), el guion completo se siente ágil | | | |
| 12 | **Exportar a Excel**: el archivo se descarga y se abre (en iPhone, desde *Archivos*) | | | |
| 13 | Enlace de invitación del correo: crear contraseña y entrar | | | |
| 14 | Aviso «Hay una versión nueva» después de publicar un cambio, y **Actualizar** | | | |
| 15 | Girar el teléfono: nada se corta | | | |
| 16 | Letra grande del sistema: los botones siguen cabiendo | | | |
| 17 | Admin desactiva: el teléfono deja de ver datos al tocar algo | | | |

**Puntos a vigilar en iPhone:**

- **Sesión de la app instalada.** La app instalada no comparte la sesión con Safari. Si la persona crea su contraseña desde el correo (que abre Safari), al abrir el ícono debe ingresar otra vez. Es normal en iPhone; conviene decirlo en la capacitación.
- **Excel desde la app instalada.** Revisar si la descarga se abre bien o si conviene exportar desde Safari.
- **Cámara.** La app usa el selector estándar del teléfono, así que debería ofrecer «Tomar foto» y «Fototeca».

## 4. Ensayo de la demo

- [ ] Un ensayo completo con `09-guion-demo.md`, en los dispositivos reales y con la app publicada. Medir el tiempo (objetivo: unos 20 minutos).
- [ ] Recargar los datos de demo después del ensayo.
- [ ] Un último vistazo el mismo día: ingresar en los 4 dispositivos y revisar que no haya versión nueva pendiente.
