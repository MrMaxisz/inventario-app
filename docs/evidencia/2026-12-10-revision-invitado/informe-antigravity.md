# Informe de revisión de la demo como invitado — Antigravity

- **Fecha:** 2026-12-10
- **Encargo:** `docs/handoff/09-antigravity-revision-demo-invitado.md`
- **URL evaluada:** `https://inventario-demo-f5c.pages.dev`
- **Acceso utilizado:** únicamente el botón «Entrar como invitado (solo lectura)»
- **Navegador y viewports:** Chromium (Playwright), escritorio `1280×800` y móvil `375×812` (`isMobile`, táctil, `es-SV`)
- **Alcance:** solo revisión y reporte, sin cambios de código ni instalaciones.

---

## a) Hallazgos

### H-01 · Severidad: Alta — La pantalla «Equipo» expone al invitado a todos los usuarios demo (correos y teléfono)

- **Pantalla:** Proyecto Demo A → `Equipo` (`/p/.../equipo`)
- **Viewport:** Escritorio (`1280×800`) y Móvil (`375×812`)
- **Capturas:** (capturas retiradas porque mostraban un teléfono real)
- **Pasos para reproducirlo:**
  1. Abre `https://inventario-demo-f5c.pages.dev` y pulsa «Entrar como invitado (solo lectura)».
  2. Entra a «Edificio de oficinas · Proyecto Demo A».
  3. Abre `Equipo` en el menú lateral (escritorio) o en `Más → Equipo` (móvil).
- **Qué esperabas:** Ver únicamente tu propio registro de invitado (`Invitado (tú)`), sin mostrar a otras personas del proyecto.
- **Qué pasó:** Se muestra el listado completo de **8 personas** con sus nombres, correos electrónicos ficticios (`admin@demo.test`, `residente@demo.test`, `bodega@demo.test`, `gerente@demo.test`, `compras@demo.test`, `tecnico@demo.test`, `lectura@demo.test`), roles, permisos extra y el número telefónico `[teléfono real, retirado del informe]` en «Administración Demo». El bloque superior «Encargados de bodega» también nombra a tres usuarios.
- **Sugerencia concreta:** Restringir la consulta/RLS de miembros del proyecto para sesiones de invitado de modo que solo devuelva su propia fila (y ajustar u ocultar el bloque «Encargados de bodega» para invitados).

---

### H-02 · Severidad: Media — «Ayuda» muestra el formulario de envío activo al invitado y marca pasos de escritura/cuenta como «Te toca»

- **Pantalla:** `Ayuda` (`/ayuda` y `/ayuda?ver=mensajes`)
- **Viewport:** Escritorio (`1280×800`) y Móvil (`375×812`)
- **Capturas:** `17-escritorio-ayuda.png`, `17b-escritorio-ayuda-mensajes.png`, `34-movil-ayuda.png`
- **Pasos para reproducirlo:**
  1. Entra como invitado y abre `Ayuda` (arriba o desde `Más → Ayuda y sugerencias`).
  2. En `Guía inicial`, baja hasta la sección `Paso a paso` y revisa las etiquetas «Te toca».
  3. Cambia a la pestaña `Preguntas y sugerencias` (`/ayuda?ver=mensajes`).
- **Qué esperabas:** Que en modo invitado solo lectura no aparezca un formulario activo para enviar mensajes y que las etiquetas «Te toca» coincidan con lo que un invitado realmente puede hacer.
- **Qué pasó:** En `Preguntas y sugerencias` aparece activo el formulario «Envía una pregunta o sugerencia» con selectores y campo de texto habilitados (no se intentó enviar para respetar la regla de no probar permisos de escritura). En `Paso a paso`, se marcan como `Te toca` guías que el invitado no puede realizar: «Subir y descargar una planilla», «Registrar un imprevisto y leer la proyección al cierre» y «Cambiar mi contraseña o activar la verificación en dos pasos» (esta última ni siquiera existe para invitados en `Mi cuenta`).
- **Sugerencia concreta:** Reemplazar el formulario de `/ayuda?ver=mensajes` por un aviso informativo de solo lectura cuando la sesión sea de invitado, y excluir las acciones de escritura y gestión de contraseña de la marca `Te toca` para invitados.

---

### H-03 · Severidad: Media — Anillo de foco ámbar con contraste insuficiente (< 3:1) y campos de texto sin anillo de foco externo

- **Pantalla:** Pantalla de acceso (`/ingresar`) y navegación por menú/tablas (`/p/.../inventario`)
- **Viewport:** Escritorio (`1280×800`) y Móvil (`375×812`)
- **Capturas:** `01b-escritorio-acceso-foco-tab.png`, `01c-escritorio-acceso-foco-correo.png`, `19c-escritorio-teclado-menu.png`, `19d-escritorio-teclado-tabla.png`
- **Pasos para reproducirlo:**
  1. Abre `https://inventario-demo-f5c.pages.dev` y presiona `Tab` repetidamente por `Correo`, `Contraseña`, `Mostrar`, `Ingresar`, `¿Olvidaste tu contraseña?` y `Entrar como invitado (solo lectura)`.
  2. Ya dentro de Proyecto Demo A → `Inventario`, recorre con `Tab` el menú lateral, el buscador y los enlaces de la tabla.
- **Qué esperabas:** Un anillo de foco claramente distinguible en todos los controles (incluidos los campos de texto) con contraste no textual ≥ 3:1 (WCAG 2.1 criterio 1.4.11).
- **Qué pasó:** En enlaces y botones el contorno `outline: 2px solid rgb(229, 160, 25)` (`#E5A019`) tiene un contraste de **2.24:1** sobre blanco (`#FFFFFF`) y **1.99:1** sobre el fondo `#EEF2F5` (ambos por debajo de 3:1). Además, los campos `<input>` (`Correo`, `Contraseña`, `Buscar material o código…`) aplican `outline-style: none` y `box-shadow: none`, cambiando solo un borde de 1 px difícil de distinguir.
- **Sugerencia concreta:** Usar el tono oscuro de la marca (`#1C2631`, contraste 15.32:1 sobre blanco, ya aplicado en el botón «Ingresar») o un doble anillo oscuro + ámbar en `:focus-visible`, extendiéndolo también a `<input>`, `<select>` y `<textarea>`.

---

### H-04 · Severidad: Media — En móvil (`Mis proyectos`) desaparece «Catálogo» de la cabecera y los accesos superiores miden solo 20 px de alto

- **Pantalla:** `Mis proyectos` (`/`), `Catálogo`, `Ayuda` y `Mi cuenta`
- **Viewport:** Móvil (`375×812`)
- **Capturas:** `21-movil-mis-proyectos.png`, `33-movil-catalogo.png`, `35-movil-mi-cuenta.png`
- **Pasos para reproducirlo:**
  1. Abre la demo en un viewport de `375×812` y entra como invitado.
  2. Observa la barra superior en `Mis proyectos`.
- **Qué esperabas:** Encontrar acceso directo a `Catálogo`, `Ayuda` y `Mi cuenta` igual que en escritorio, con áreas táctiles cómodas (≥ 44×44 px).
- **Qué pasó:** En móvil la cabecera superior solo muestra `Inventario`, `Cuenta` (`45×20 px`), `Ayuda` (`40×20 px`) y `Salir` (`27×20 px`). El enlace `Catálogo` no aparece en `Mis proyectos` en móvil (solo se encuentra después de entrar a un proyecto y tocar `Más → Catálogo`). Además, los enlaces superiores de 20 px de alto y el botón `¿Olvidaste tu contraseña?` en `/ingresar` (`20 px`) son demasiado pequeños para tocar con precisión en campo.
- **Sugerencia concreta:** Mantener acceso a `Catálogo` desde `Mis proyectos` en móvil (p. ej. botón compacto o barra secundaria) y dar `min-h-[44px]` y padding horizontal suficiente a los enlaces de cabecera y botones de acción.

---

### H-05 · Severidad: Media — En escritorio (`1280×800`), la barra lateral recorta el botón «Salir» y los chips de `Inventario` se cortan a la derecha sin aviso de scroll

- **Pantalla:** Todas las pantallas de Proyecto Demo A (menú lateral) y `Inventario` (filtros de categoría)
- **Viewport:** Escritorio (`1280×800`)
- **Capturas:** `15-escritorio-equipo.png`, `19-escritorio-form-entrada.png`, `19c-escritorio-teclado-menu.png`
- **Pasos para reproducirlo:**
  1. En `1280×800`, entra como invitado y abre Proyecto Demo A → `Inventario` o `Equipo`.
  2. Observa el borde inferior izquierdo del menú lateral y el extremo derecho de los chips de categoría en `Inventario`.
- **Qué esperabas:** Que el botón `Salir` se vea completo dentro de la pantalla y que todos los filtros de categoría sean visibles o muestren una pista clara de desplazamiento.
- **Qué pasó:** La franja superior «Entraste como invitado…» desplaza hacia abajo el `<aside>` de altura `800 px`, dejando el botón `Salir` entre `y = 822` y `y = 842` (cortado o fuera del viewport de 800 px). En `Inventario`, la fila de chips corta el último botón (`Incluir ago…`) contra el borde derecho sin barra ni degradado que indique scroll horizontal.
- **Sugerencia concreta:** Ajustar el layout principal a un contenedor flex en columna de `h-dvh` (o restar la altura de la franja al `<aside>`) para que `Salir` nunca quede recortado; en escritorio, permitir `flex-wrap` en los chips de `Inventario` o mostrar flecha/degradado de desplazamiento.

---

### H-06 · Severidad: Media — En «Presupuesto → Por nivel o frente» se muestran alertas rojas «Se pasa por $2,329.75» aunque el proyecto tiene $22,670.25 disponibles

- **Pantalla:** Proyecto Demo A → `Presupuesto` (`/p/.../presupuesto`)
- **Viewport:** Escritorio (`1280×800`) y Móvil (`375×812`)
- **Capturas:** `12-escritorio-presupuesto.png`, `29-movil-presupuesto.png`
- **Pasos para reproducirlo:**
  1. Entra como invitado a Proyecto Demo A y abre `Presupuesto`.
  2. Compara la tarjeta superior `Proyección al cierre` con la tabla inferior `Por nivel o frente`.
- **Qué esperabas:** Información consistente: si el proyecto no tiene frentes creados todavía, que no alarme con un sobregiro falso.
- **Qué pasó:** Arriba indica «Al ritmo actual terminarías con $22,670.25 de ahorro» (9.3 % usado), pero la tabla `Por nivel o frente` calcula `Asignado $0.00` menos `$1,763.85` ejecutado y `$565.90` comprometido, mostrando dos insignias rojas **`Se pasa por $2,329.75`** en `Sin frente` y en `Total`.
- **Sugerencia concreta:** Cuando no existan frentes asignados (o en la fila `Sin frente`), mostrar «Sin asignación por frente» en tono neutro en lugar de «Se pasa por…», y no presentar un `Total` en rojo si el presupuesto general de materiales aún tiene saldo disponible.

---

### H-07 · Severidad: Media — Falta enlace «Saltar al contenido» para navegación con teclado

- **Pantalla:** Layout de proyecto (`/p/.../*`)
- **Viewport:** Escritorio (`1280×800`)
- **Capturas:** `19c-escritorio-teclado-menu.png`, `19d-escritorio-teclado-tabla.png`
- **Pasos para reproducirlo:**
  1. Entra a Proyecto Demo A → `Inventario`.
  2. Presiona `Tab` desde el inicio del documento hasta llegar al buscador o a la tabla.
- **Qué esperabas:** Un enlace «Saltar al contenido» en el primer `Tab` para evitar recorrer todo el menú lateral en cada cambio de pantalla.
- **Qué pasó:** No existe enlace de salto; se necesitan **17 pulsaciones de `Tab`** por el `<aside>` antes de llegar al primer control de `<main>` (y 12 más por los chips de categoría antes de entrar a la primera fila de la tabla).
- **Sugerencia concreta:** Añadir un enlace `<a href="#contenido-principal" class="sr-only focus:not-sr-only ...">Saltar al contenido</a>` al inicio del documento.

---

### H-08 · Severidad: Baja — En «Mis proyectos», una búsqueda sin coincidencias muestra «No tienes proyectos activos»

- **Pantalla:** `Mis proyectos` (`/`)
- **Viewport:** Escritorio (`1280×800`) y Móvil (`375×812`)
- **Pasos para reproducirlo:**
  1. Entra como invitado a `Mis proyectos`.
  2. Escribe un texto sin coincidencias (por ejemplo, `zzzz-no-existe`) en «Buscar proyecto…».
- **Qué esperabas:** Un mensaje que indique que ningún proyecto coincide con la búsqueda y una opción rápida para limpiar el filtro.
- **Qué pasó:** Aunque la pestaña sigue diciendo `Activos (2)`, el contenido muestra: «No tienes proyectos activos. Si deberías ver un proyecto, pídele al administrador que te asigne.»
- **Sugerencia concreta:** Distinguir el estado vacío por búsqueda sin resultados del estado sin proyectos asignados, y añadir un botón «Limpiar búsqueda».

---

### H-09 · Severidad: Baja — Al pulsar «Entrar como invitado (solo lectura)», el texto de carga aparece en el botón «Ingresar»

- **Pantalla:** Pantalla de acceso (`/ingresar`)
- **Viewport:** Escritorio (`1280×800`) y Móvil (`375×812`)
- **Pasos para reproducirlo:**
  1. Abre `https://inventario-demo-f5c.pages.dev`.
  2. Haz clic en «Entrar como invitado (solo lectura)» y observa ambos botones durante los ~2–3 s de espera.
- **Qué esperabas:** Que el botón «Entrar como invitado (solo lectura)» mostrara «Entrando…» para confirmar que recibió el clic.
- **Qué pasó:** Ambos botones se deshabilitan, pero el botón ámbar superior (`Ingresar`, correspondiente al formulario de correo y contraseña) cambia a `Ingresando…`, mientras «Entrar como invitado (solo lectura)» mantiene su texto estático.
- **Sugerencia concreta:** Separar el estado de carga de ambos botones para que el indicador visual aparezca exactamente en el botón que pulsaste.

---

### H-10 · Severidad: Baja — Inconsistencias en contadores y estados vacíos de `Inventario`, `Herramientas`, `Niveles y frentes` y `Expediente`

- **Pantalla:** `Inventario`, `Herramientas`, `Niveles y frentes` y `Expediente` en Proyecto Demo A
- **Viewport:** Escritorio (`1280×800`) y Móvil (`375×812`)
- **Capturas:** `10-escritorio-herramientas.png`, `11-escritorio-niveles-frentes.png`, `13-escritorio-expediente.png`, `27-movil-herramientas.png`
- **Pasos para reproducirlo:**
  1. En `Inventario`, escribe `AMA-PLA-8` en el buscador (1 material con existencia 857 u y mínimo 100 u) y revisa el subtítulo superior.
  2. Abre `Herramientas`, `Niveles y frentes` y `Expediente` en Proyecto Demo A.
- **Qué esperabas:** Que el contador «bajo mínimo» refleje los resultados visibles (o indique que es del total), que el estado vacío sin filtros no culpe a la búsqueda y que Demo A incluya ejemplos ficticios para evaluar esas secciones.
- **Qué pasó:** Al filtrar `AMA-PLA-8`, el subtítulo dice `1 material · valor $25.71 🔑 · 1 bajo mínimo` (aunque ese material no está bajo mínimo). En `Herramientas`, con `0 en el proyecto` y sin ningún filtro aplicado, el texto sugiere «Prueba con otra búsqueda o con otro filtro». Además, `Herramientas`, `Niveles y frentes` y `Expediente` no tienen registros ficticios en Proyecto Demo A.
- **Sugerencia concreta:** Alinear el conteo «bajo mínimo» al conjunto filtrado, mostrar un texto vacío distinto cuando el total sea 0, y agregar datos ficticios de demostración en `Herramientas`, `Niveles y frentes` y `Expediente`.

---

### H-11 · Severidad: Baja — En móvil, tablas horizontales sin pista de scroll (`Reportes`, `Presupuesto`) y tarjetas de `Movimientos` truncadas a una línea

- **Pantalla:** `Reportes`, `Presupuesto` y `Movimientos`
- **Viewport:** Móvil (`375×812`)
- **Capturas:** `24-movil-movimientos.png`, `29-movil-presupuesto.png`, `31-movil-reportes.png`
- **Pasos para reproducirlo:**
  1. En `375×812`, abre `Reportes` (pestaña `Existencias`), `Presupuesto` (tabla `Por nivel o frente`) y `Movimientos`.
- **Qué esperabas:** Ver datos clave sin tener que adivinar que existe desplazamiento horizontal, y leer el destino completo de cada movimiento.
- **Qué pasó:** En `Reportes` solo caben `Código` y `Material` (las otras 7 columnas, incluida `Existencia` y `Valor (USD)`, quedan ocultas a la derecha sin sombra ni aviso); igual ocurre con las 4 últimas columnas de `Por nivel o frente` en `Presupuesto`. En `Movimientos`, cada fila corta el destino al final de una sola línea (`01/12/2026, 08:07 a. m. · retiró Técnico Demo · Ta…`), los campos `Desde`/`Hasta` se apilan en media columna con formato `mm/dd/yyyy`, y los chips de filtro miden `30 px` de alto.
- **Sugerencia concreta:** Mostrar vista de tarjetas o un degradado lateral con etiqueta «Desliza →» en las tablas anchas de móvil; permitir 2 líneas en las filas de `Movimientos`, poner `Desde` y `Hasta` en dos columnas lado a lado y subir la altura de los chips a ≥ 40–44 px.

---

### H-12 · Severidad: Baja — Advertencia repetida de React Router (`HydrateFallback`) en consola al cargar rutas diferidas directamente

- **Pantalla:** Cualquier ruta con carga diferida (`/p/.../inventario`, `/movimientos`, `/catalogo`, `/ayuda`, etc.) al recargar o entrar por URL directa
- **Viewport:** Escritorio (`1280×800`) y Móvil (`375×812`)
- **Pasos para reproducirlo:**
  1. Abre DevTools → Consola.
  2. Recarga directamente la URL `/p/.../inventario` o navega por URL directa a otra ruta lazy.
- **Qué esperabas:** Consola completamente limpia sin advertencias repetidas.
- **Qué pasó:** No hubo errores ni violaciones de CSP, pero en cada carga directa se imprime la advertencia `No HydrateFallback element provided to render during initial hydration`.
- **Sugerencia concreta:** Configurar un componente `HydrateFallback` simple en las rutas diferidas del router.

---

## b) Tabla de la sección «Qué recorrer»

| # | Punto a recorrer | Resultado | Motivo y evidencia |
|---|---|---|---|
| 1 | **Pantalla de acceso** (claridad de app/demo, «Mostrar», foco en correo, contraste, anillo de foco con Tab) | **Falla** | Se entiende bien qué es la app y que es demo («Entorno de demostración · datos ficticios»). El foco inicial cae en `#correo`, «Mostrar» alterna a «Ocultar» y el contraste de todo el texto supera AA (`4.72:1` a `15.32:1`). **Falla** en el anillo de foco: los `<input>` tienen `outline: none` y el contorno ámbar `#E5A019` de botones/enlaces solo alcanza `2.24:1` sobre blanco (`1.99:1` sobre fondo gris, < `3:1`). Capturas: `01-escritorio-acceso.png`, `01b-escritorio-acceso-foco-tab.png`, `01c-escritorio-acceso-foco-correo.png`, `20-movil-acceso.png`. |
| 2 | **Entrada como invitado** (tiempo y franja «Entraste como invitado…») | **Pasa** | Tarda **2.94 s** en escritorio (`1.96 s` hasta cambiar de ruta + `0.98 s` de carga de proyectos) y **2.48 s** en móvil. Aparece en todas las pantallas la franja «Entraste como invitado: solo puedes consultar. Los datos son ficticios.». (Nota menor H-09: el texto «Ingresando…» aparece en el botón «Ingresar»). Capturas: `02-escritorio-mis-proyectos.png`, `21-movil-mis-proyectos.png`. |
| 3 | **Mis proyectos** (buscador, pestañas Activos y Archivados) | **Pasa** | El buscador filtra correctamente (`Demo A`) y las pestañas `Activos (2)` y `Archivados (1)` (`DEMO-C`) funcionan en escritorio y móvil. (Detalles menores H-04 y H-08: texto vacío confuso al buscar sin coincidencias y falta «Catálogo» en cabecera móvil). Capturas: `02-escritorio-mis-proyectos.png`, `03-escritorio-proyectos-archivados.png`, `21-movil-mis-proyectos.png`. |
| 4.1 | **Demo A · Inicio** | **Pasa** | Muestra tarjetas de resumen, costos contra presupuesto, «Por atender» y últimos movimientos sin desbordamiento en escritorio ni móvil. Capturas: `04-escritorio-demoA-inicio.png`, `22-movil-demoA-inicio.png`. |
| 4.2 | **Demo A · Inventario** (buscar material y abrir detalle) | **Pasa** | Muestra 29 materiales, filtra por código/nombre (`AMA-PLA-8`) y abre la ficha con existencia, proveedores/SKU ficticios y kardex en ambos viewports. (Detalles menores H-05 y H-10: último chip cortado en 1280 px y contador «1 bajo mínimo» no filtrado). Capturas: `05-escritorio-inventario.png`, `06-escritorio-inventario-detalle.png`, `23-movil-inventario.png`, `23b-movil-inventario-detalle.png`. |
| 4.3 | **Demo A · Movimientos** (filtros, entrada con foto y salida) | **Pasa** | Funcionan todos los filtros (`Todos`: 40 + «Ver más», `Entradas`: 5, `Salidas`: 35, `Ajustes y reversiones`: 2, `Por revisar`: 1, rango `Desde`/`Hasta` 01–15/11: 10). Se abrió `Entrada #43` con foto de comprobante ficticio cargada correctamente (`900×1200 px`, sin errores CSP) y `Salida #58` en escritorio y móvil. (Detalle menor H-11 en móvil). Capturas: `07-escritorio-movimientos.png`, `07b-escritorio-movimiento-entrada-foto.png`, `07c-escritorio-movimiento-salida.png`, `24-movil-movimientos.png`, `24b-movil-entrada-foto.png`, `24c-movil-salida.png`. |
| 4.4 | **Demo A · Requisiciones** | **Pasa** | Muestra pestañas de estado y dos requisiciones abiertas (`REQ-0004` y `REQ-0002`); el detalle abre correctamente con materiales y seguimiento. Capturas: `08-escritorio-requisiciones.png`, `25-movil-requisiciones.png`. |
| 4.5 | **Demo A · Compras urgentes** | **Pasa** | Muestra filtros y `Compra urgente #2` ($18.40, pendiente); el detalle carga sus materiales y la foto del comprobante (`900×1200 px`). Capturas: `09-escritorio-compras-urgentes.png`, `26-movil-compras-urgentes.png`. |
| 4.6 | **Demo A · Herramientas** | **Pasa** | La pantalla carga sin errores y sin desbordamiento en escritorio y móvil, pero Demo A tiene `0` herramientas (no se pudieron ver tarjetas/tablas con datos; ver H-10 por el mensaje vacío). Capturas: `10-escritorio-herramientas.png`, `27-movil-herramientas.png`. |
| 4.7 | **Demo A · Niveles y frentes** | **Pasa** | La pantalla carga limpia en ambos viewports con estado vacío «Todavía no hay frentes» (sin datos ficticios en Demo A). Capturas: `11-escritorio-niveles-frentes.png`, `28-movil-niveles-frentes.png`. |
| 4.8 | **Demo A · Presupuesto** | **Falla** | Carga la partida `1 · General` y la proyección ($22,670.25 disponibles), pero la sección `Por nivel o frente` marca en rojo **`Se pasa por $2,329.75`** en `Sin frente` y `Total` al no haber frentes asignados (ver H-06). Capturas: `12-escritorio-presupuesto.png`, `29-movil-presupuesto.png`. |
| 4.9 | **Demo A · Expediente** | **Pasa** | Carga sin errores con filtro por tipo y buscador por nombre en escritorio y móvil; en Demo A muestra «Todavía no hay documentos». Capturas: `13-escritorio-expediente.png`, `30-movil-expediente.png`. |
| 4.10 | **Demo A · Reportes** (exportar a Excel) | **Pasa** | Al pulsar «Exportar a Excel» se descargó correctamente el archivo `existencias-DEMO-A-2026-12-10.xlsx` (`5,239 bytes`, cabecera ZIP/XLSX válida) tanto en escritorio como en móvil. (Detalle menor H-11 en tabla móvil). Capturas: `14-escritorio-reportes.png`, `31-movil-reportes.png`. |
| 4.11 | **Demo A · Equipo** (solo verte a ti mismo como invitado) | **Falla** | **Hallazgo alto (H-01):** muestra **8 personas** (las 7 cuentas demo con correos, roles, permisos y un teléfono `[teléfono real, retirado del informe]`) en lugar de mostrar solo al invitado. Capturas: (capturas retiradas porque mostraban un teléfono real). |
| 5 | **Arriba** (`Catálogo`, `Ayuda` y `Mi cuenta`) | **Falla** | `Mi cuenta` **pasa** (muestra únicamente el aviso de invitado y los 3 proyectos) y `Catálogo` **pasa** en consulta (34 materiales, 4 proveedores, 7 unidades), aunque falta en la cabecera de `Mis proyectos` en móvil (H-04). **Falla** en `Ayuda`: `/ayuda?ver=mensajes` ofrece el formulario activo de envío al invitado y `Guía inicial` marca acciones bloqueadas como `Te toca` (H-02). Capturas: `16-escritorio-catalogo.png`, `17-escritorio-ayuda.png`, `17b-escritorio-ayuda-mensajes.png`, `18-escritorio-mi-cuenta.png`, `33-movil-catalogo.png`, `34-movil-ayuda.png`, `35-movil-mi-cuenta.png`. |
| 6 | **Formularios de registro** (abrir una entrada o una salida) | **Pasa** | Como invitado no aparece botón «＋ Registrar». Al abrir directamente `/registrar/entrada` muestra «No puedes registrar entradas aquí · Solo el bodeguero o el residente del proyecto registran entradas.» y `/registrar/salida` muestra «No puedes registrar salidas aquí · Las salidas las registra el bodeguero o el residente; los ajustes, quien tiene ese permiso.», ambos con botón «Volver al inventario». El mensaje se entiende bien (podría mencionar explícitamente «Entraste como invitado»). Capturas: `19-escritorio-form-entrada.png`, `19b-escritorio-form-salida.png`, `36-movil-form-entrada.png`. |
| 7 | **Teclado** (Tab por el menú y por una tabla) | **Falla** | El orden de tabulación es lógico, sin trampas de teclado, y cada fila de la tabla de `Inventario` es alcanzable vía enlace `<a>`. **Falla** porque no hay enlace «Saltar al contenido» (17 Tabs para salir del menú lateral, H-07), los `<input>` carecen de anillo de foco y el contorno ámbar tiene contraste < 3:1 (H-03). Capturas: `19c-escritorio-teclado-menu.png`, `19d-escritorio-teclado-tabla.png`. |
| 8 | **Consola del navegador** (errores y violaciones CSP) | **Pasa** | **0 errores de consola**, **0 errores de página (`pageerror`)**, **0 errores HTTP (≥ 400)** y **0 violaciones de `Content-Security-Policy`** en todo el recorrido de escritorio y móvil. Solo se observaron advertencias repetidas de React Router sobre `HydrateFallback` al cargar rutas diferidas directamente (H-12). |
| 9 | **Cabeceras** (`CSP`, `COOP`, `CORP`) | **Pasa** | Las tres cabeceras están presentes y bien configuradas en la respuesta `200 OK` de `https://inventario-demo-f5c.pages.dev`:<br>• `content-security-policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co; font-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; upgrade-insecure-requests`<br>• `cross-origin-opener-policy: same-origin`<br>• `cross-origin-resource-policy: same-site`<br>(También presentes: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(), microphone=()`). |
| 10 | **Lighthouse en móvil** (pantalla de acceso: rendimiento, accesibilidad, buenas prácticas) | **No se pudo comprobar** | Lighthouse CLI no está instalado en este equipo y el encargo prohíbe instalar paquetes; al consultar la API pública de PageSpeed Insights devolvió `HTTP 429 Too Many Requests`. Como referencia complementaria medida directamente en Chromium móvil (`375×812`) sobre `/ingresar`: **TTFB 26 ms**, **FCP 392 ms**, **LCP 432 ms**, **CLS 0**, **6 peticiones**, **194.7 KB transferidos**, `lang="es-SV"`, meta `viewport` y `description` presentes, y 0 errores de consola. |

---

## c) Las 10 mejoras de mayor impacto para usar la app desde el celular en bodega y en obra

1. **Agrandar todas las áreas táctiles a un mínimo de 44×44 px.** Hoy los chips de filtro miden `30 px` de alto en `Inventario`, `Movimientos`, `Requisiciones`, `Compras urgentes` y `Catálogo`, y los enlaces superiores (`Cuenta`, `Ayuda`, `Salir`) miden solo `20 px`. En bodega o en obra, con polvo, sudor o guantes, aumentar la altura y el espaciado evita toques fallidos.
2. **Convertir las tablas anchas de `Reportes` y `Presupuesto` a vista de tarjetas (o fijar columna + pista visual de desplazamiento) en 375 px.** Actualmente en `Reportes` móvil solo se ven `Código` y `Material`, dejando ocultas `Existencia` y `Valor (USD)` sin ninguna indicación visual de que puedes deslizar hacia la derecha.
3. **Permitir dos líneas en las tarjetas de `Movimientos` en móvil y mostrar la cantidad/unidad resumida.** Hoy el destino en obra (p. ej. «Tableros TD-1 a TD-4») queda cortado con puntos suspensivos tras la fecha y quién retiró, obligando a abrir cada movimiento para saber a dónde fue el material.
4. **Hacer visible el acceso a `Catálogo` desde `Mis proyectos` en móvil y añadir botón «Limpiar» dentro de todos los buscadores.** En celular, tener que entrar a un proyecto y luego abrir `Más` solo para consultar el catálogo retrasa las consultas rápidas en bodega; un botón `✕` dentro del buscador ahorra borrar carácter por carácter con una sola mano.
5. **Poner los filtros `Desde` y `Hasta` de `Movimientos` en dos columnas lado a lado (`grid-cols-2`) con accesos rápidos («Hoy», «Últimos 7 días», «Este mes»).** En 375 px actualmente se apilan a media anchura y muestran `mm/dd/yyyy`; botones rápidos de periodo ahorran manipular el selector de fecha del celular en obra.
6. **Añadir un indicador visual de desplazamiento horizontal en todas las filas de chips.** En móvil (y también en `Inventario` a 1280 px), las filas de chips se cortan abruptamente en el borde derecho sin degradado ni flecha que muestre que hay más categorías (`Cajas`, `Iluminación`, `Tubería`, `Por revisar`).
7. **Fijar la barra de búsqueda de `Inventario` al desplazarse (`sticky`) y mantener visible el acceso rápido a «Bajo mínimo».** Cuando el proyecto tiene decenas de materiales (29 en Demo A, muchos más en una obra real), no tener que subir hasta arriba para buscar el siguiente ítem agiliza mucho el despacho en ventanilla.
8. **Mejorar la legibilidad y contraste al sol (exteriores de obra) en indicadores de foco, etiquetas secundarias y el menú `Más`.** Aumentar el contraste de los anillos de foco (de 2.24:1 a ≥ 3:1), oscurecer ligeramente los textos secundarios y añadir un fondo semitransparente detrás del menú emergente `Más` facilita distinguir qué está activo bajo luz solar directa.
9. **Agregar un visor con pellizco/zoom a pantalla completa para las fotos de comprobantes.** En `Entrada #43` y `Compra urgente #2` las fotos cargan nítidas (`900×1200 px`), pero en un celular en obra revisar números de factura o cantidades pequeñas es mucho más cómodo si al tocar la imagen se abre en un visor con zoom y botón claro de cerrar.
10. **Mostrar un resumen compacto del encabezado del proyecto en móvil para ganar espacio vertical útil.** Actualmente la franja superior de invitado (2 líneas) + el encabezado del proyecto (con la lista de encargados de bodega truncada) ocupan ~115 px fijos antes del título de cada pantalla; compactar esa cabecera deja más filas visibles de inventario y movimientos en pantallas pequeñas.
