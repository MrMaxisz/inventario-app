# Correos de la app en español

Los correos que manda Supabase Auth ya salen en español y con el mismo diseño. Las plantillas están en `supabase/templates/` y se configuran en `supabase/config.toml`.

| Correo | Cuándo sale | Plantilla |
|---|---|---|
| Invitación | El administrador invita a alguien o le reenvía la invitación | `invitacion.html` (saluda con el nombre de la persona) |
| Crear contraseña nueva | «¿Olvidaste tu contraseña?», o el administrador envía el enlace | `recuperacion.html` |
| Confirmar nuevo correo | Si se cambia el correo de una cuenta | `cambio_correo.html` |
| Aviso: se cambió tu contraseña | Después de cambiarla en Mi cuenta o con el enlace | `aviso_contrasena_cambiada.html` |
| Aviso: verificación en dos pasos activada o quitada | Al activarla o quitarla en Mi cuenta | `aviso_2fa_activada.html`, `aviso_2fa_desactivada.html` |
| Enlace mágico, confirmación de registro, código de verificación | Hoy la app no los usa; quedan en español por si acaso | `enlace_magico.html`, `confirmacion.html`, `reautenticacion.html` |

Todos dicen «Inventario por proyecto» y «la empresa», sin el nombre de la empresa cliente. Llevan un botón y, debajo, la misma dirección para copiarla si el botón no funciona.

**Probado en local el 05/12/2026** con Mailpit (`http://127.0.0.1:54324`): la invitación (con el nombre), la recuperación y el aviso de contraseña cambiada salieron en español.

## Aplicarlas en la nube

**Antes hace falta el SMTP de la empresa.** El 05/12/2026, `config push` respondió que los proyectos del plan gratuito no pueden modificar las plantillas mientras usen el servicio de correo incluido de Supabase (código `entitlement_required`). No se aplicó nada. Por eso, en la nube los correos siguen saliendo en inglés hasta configurar el SMTP (siguiente sección). Después:

```powershell
npx supabase config push
```

El comando muestra qué cambia y pregunta por cada servicio:

- **Auth:** responde `y`. Solo cambian los asuntos y el contenido de las plantillas y los avisos.
- **Storage** (u otro servicio que no esperabas): responde `N`.

Además, el servicio incluido tiene un límite bajo de correos por hora y puede que solo envíe a los miembros del equipo del proyecto (verificar en el panel). Por eso, para usar la app con el personal hace falta el SMTP de la empresa.

## Invitar sin correo: enlace para compartir (19/12/2026)

Mientras no haya SMTP, el correo incluido de Supabase solo entrega a los miembros del equipo de Supabase (lo dice su documentación), así que las invitaciones al personal no llegan. Por eso la app ofrece **enlaces**:

- **Usuarios → Invitar persona → «Te doy un enlace»** (opción por defecto): crea la cuenta sin enviar correo y muestra un mensaje con el enlace para copiarlo, abrir WhatsApp o compartirlo.
- En la ficha de cada persona: **Obtener enlace de invitación** (si nunca entró) u **Obtener enlace para cambiar contraseña** (si ya tiene cuenta).

Cada enlace sirve una sola vez y vence en 24 horas (`otp_expiry = 86400`). Generar uno nuevo invalida el anterior. Da acceso a la cuenta: se manda solo a esa persona, nunca a un grupo. Lo genera la Edge Function `admin-usuarios` (acciones `invitar` con `modo: "enlace"` y `generar_enlace`), solo para administradores con 2FA.

**Vista previa de WhatsApp (corregido el 19/12/2026).** Al principio el enlace compartido era el de Supabase (`/auth/v1/verify`). WhatsApp lo abre solo, para armar la vista previa, apenas se pega en el chat, y eso gastaba el código de un solo uso. En la base real se vio que cada enlace se usaba entre 6 y 11 segundos después de generarlo. Ahora el enlace lleva a la app (`/restablecer?token_hash=…&tipo=invite|recovery`), que muestra «Continuar» y usa el código (`verifyOtp`) solo cuando la persona lo toca. Abrir la página sin tocar el botón no gasta nada.

## SMTP de la empresa (pendiente)

Para que los correos salgan desde una dirección de la empresa (por ejemplo `inventario@<dominio>`), sin el límite del servicio incluido, la empresa debe dar estos datos:

- servidor SMTP (host) y puerto (normalmente 587 o 465);
- usuario y contraseña de esa cuenta de correo;
- dirección remitente y nombre visible (sugerido: «Inventario por proyecto»).

**Recomendado: configurarlo en el panel** (*Authentication → Emails → SMTP Settings*, verificar el nombre exacto). La contraseña queda guardada solo en Supabase y no pasa por el repositorio ni por tu computadora. Después, sube el límite de correos por hora en *Authentication → Rate Limits* según lo que permita el proveedor de correo (verificar).

**Alternativa por archivo:**

1. Descomenta el bloque `[auth.email.smtp]` de `config.toml` y escribe el servidor, puerto, usuario y remitente.
2. La contraseña se lee de la variable de entorno `SMTP_CONTRASENA`: defínela solo en la terminal antes de correr `npx supabase config push`, nunca en un archivo.

Para que no lleguen a spam, el dominio de la empresa debe tener SPF y DKIM para ese servidor. Lo configura quien administra el correo de la empresa.

Después de configurar el SMTP, prueba con un usuario de prueba: «¿Olvidaste tu contraseña?» en la app publicada. Revisa que llegue a la bandeja de entrada, no a spam, y que el enlace abra la app.

## Nota sobre el entorno local

`supabase/.temp/rest-version` guardaba la versión de PostgREST del proyecto en la nube (v17.1), y esa imagen no está publicada. Por eso `supabase start` fallaba. Se apartó como `rest-version.nube` el 05/12/2026 y la CLI usa su versión por defecto. Es un archivo de caché que no se sube al repositorio.
