# Brief 09 · Antigravity · Revisión de la demo como invitado

Rama: `fase-5-endurecimiento`. Lee `AGENTS.md` primero. **No cambies código**: solo revisa y reporta.

Contexto: la demo pública ya tiene acceso de invitado (solo lectura). Este encargo reemplaza la revisión interna que Fable no pudo hacer, porque su navegador no hace clic.

## Reglas

- Trabaja **solo** en https://inventario-demo-f5c.pages.dev. Todos los datos son ficticios.
- Entra **únicamente** con el botón «Entrar como invitado (solo lectura)». No uses ni pidas otras cuentas o contraseñas.
- No intentes saltarte los permisos ni atacar la app. Si un formulario dice que no tienes permiso, anótalo y sigue.
- No instales nada ni publiques nada.

## Qué recorrer

En escritorio (1280 px) y en móvil (375 px):

1. **Pantalla de acceso.** Indica si se entiende qué es la app y que es una demo. Revisa el botón «Mostrar» contraseña, el foco inicial en el correo, el contraste y el anillo de foco con Tab.
2. **Entrada como invitado.** Mide cuánto tarda. Debe aparecer la franja «Entraste como invitado…».
3. **Mis proyectos.** Prueba el buscador y las pestañas Activos y Archivados.
4. **Proyecto Demo A.** Revisa estas pantallas:
   - Inicio
   - Inventario: busca un material y abre su detalle.
   - Movimientos: usa los filtros, abre una entrada con foto y una salida.
   - Requisiciones
   - Compras urgentes
   - Herramientas
   - Niveles y frentes
   - Presupuesto
   - Expediente
   - Reportes: exporta a Excel e indica si el archivo se descarga.
   - Equipo: como invitado solo debes verte a ti mismo.
5. **Arriba.** Revisa Catálogo, Ayuda y Mi cuenta. Mi cuenta debe mostrar solo el aviso y los proyectos.
6. **Formularios de registro.** Abre una entrada o una salida. Anota qué mensaje te muestra como invitado y si se entiende.
7. **Teclado.** Navega con Tab por el menú y por una tabla.
8. **Consola del navegador.** Anota errores y violaciones de Content-Security-Policy.
9. **Cabeceras.** Revisa Content-Security-Policy, Cross-Origin-Opener-Policy y Cross-Origin-Resource-Policy en la respuesta de la página.
10. **Lighthouse en móvil.** Corre Lighthouse sobre la pantalla de acceso y anota rendimiento, accesibilidad y buenas prácticas.

## Entrega

Archivo: `docs/evidencia/2026-12-10-revision-invitado/informe-antigravity.md`. Pon las capturas en la misma carpeta.

El informe lleva estas partes:

- **a) Hallazgos.** Para cada uno: severidad (alta, media o baja), pantalla, viewport, pasos exactos para reproducirlo, qué esperabas y qué pasó, y una sugerencia concreta.
- **b) Tabla de la sección «Qué recorrer».** Cada punto con Pasa, Falla o No se pudo comprobar, y el motivo.
- **c) Las 10 mejoras de mayor impacto** para usar la app desde el celular en bodega y en obra.

No inventes funciones que no viste. Si algo no lo pudiste comprobar, dilo.
