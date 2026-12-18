# Revisión de Claude · Informe de Antigravity sobre la demo como invitado

Fecha: 10/12/2026. Encargo: `docs/handoff/09-antigravity-revision-demo-invitado.md`.

## H-01 (alta): corregido y publicado el mismo día

Se confirmó con la captura: el invitado veía en «Equipo» el correo de todo el equipo y un teléfono guardado en la cuenta de administración. Se retiraron del informe ese número y las dos capturas de Equipo.

La corrección es de base de datos, no solo de pantalla:

- Migración `20261210000200_contactos_privados.sql`:
  - Nadie lee `correo` ni `telefono` directo de `perfiles`; los nombres siguen visibles.
  - La función nueva `public.contactos(ids)` entrega esos datos: cada quien ve los suyos; un invitado no ve los de nadie más; nadie ve los de un invitado.
- Cambios en la app para leer los contactos con esa función:
  - `src/lib/contactos.ts`
  - `src/auth/sesion.tsx`
  - `src/usuarios/Equipo.tsx`: además, el invitado solo ve su propia ficha.
  - `src/ayuda/Sugerencias.tsx`
- Se borró el teléfono de la cuenta de administración de la demo.
- Pruebas nuevas en `pruebas/70_pruebas_endurecimiento.sql`. Toda la suite pasa sin fallas.

Revisado en la nube con una cuenta de invitado:

| Prueba | Resultado |
|---|---|
| `perfiles?select=correo,telefono` | 403 |
| `perfiles?select=nombre` | 200 |
| `contactos()` con todos los ids | Solo devuelve los datos del propio invitado |
| Pantalla Equipo | Muestra 1 persona («Invitado (tú)») |

## Pendientes del informe

Ninguno bloquea la demo. Siguen abiertos:

- **H-02:** Ayuda muestra al invitado el formulario de sugerencias. La base igual rechaza el envío.
- **H-03 y H-07:** anillo de foco con poco contraste y falta el enlace «Saltar al contenido».
- **H-04, H-05 y H-11:** áreas táctiles pequeñas, «Salir» recortado y tablas anchas en móvil.
- **H-06:** Presupuesto marca «Se pasa por» cuando no hay frentes creados.
- **H-08 a H-10 y H-12:** textos de estados vacíos, contador «bajo mínimo», datos de demostración faltantes y la advertencia `HydrateFallback`.
- Lighthouse no se pudo correr.

## Segunda ronda: hallazgos medios y bajos (10/12/2026)

Corregidos en código. Verificados en local como invitado, en 1280×800 y 375×812:

- **H-02 · Ayuda:** el invitado ya no tiene la pestaña ni el formulario de sugerencias. Ve un aviso de solo consulta y ninguna tarea marcada «Te toca».
- **H-03 · Foco:** anillo oscuro (`--color-tinta`, contraste 15:1) con halo ámbar. Los campos de texto también lo muestran.
- **H-07 · Saltar al contenido:** es el primer elemento con Tab en todas las pantallas con barra y lleva el foco a `<main>`.
- **H-04 · Barra superior en móvil:**
  - Catálogo visible también en el celular.
  - Enlaces de 44 px de alto.
  - El logo queda sin el texto «Inventario» para que todo quepa en 375 px.
- **H-05 · Menú lateral en PC:**
  - Las franjas de invitado y de sin conexión quedan fijas arriba.
  - El menú descuenta su altura y se compactó un poco.
  - «Salir» cabe completo en 800 px de alto: en la demo publicada termina en y = 766; antes, en y = 837.
- **H-05 y H-11 · Filtros y tablas:**
  - Las filas de filtros bajan de línea en PC; en el celular se deslizan y se desvanecen al borde.
  - Los chips miden 40 px en el celular.
  - Las tablas anchas (Reportes, Presupuesto por frente, Cotizaciones) muestran una sombra donde hay más contenido.
- **H-11 · Movimientos en el celular:** el detalle ocupa hasta dos líneas y las fechas «Desde» y «Hasta» quedan lado a lado.
- **H-06 · Presupuesto por frente:** si no hay monto asignado, dice «Sin monto asignado» en gris en lugar de «Se pasa por…».
- **H-08 · Búsqueda sin resultados:** dice «Ningún proyecto coincide con la búsqueda» y ofrece «Limpiar búsqueda».
- **H-09 · Botón de invitado:** muestra «Entrando…» mientras entra.

Siguen abiertos (bajos): el contador «bajo mínimo» con filtro, datos de demostración para Herramientas, Frentes y Expediente, y la advertencia `HydrateFallback`.

Publicado en la demo el 10/12/2026 y verificado como invitado: «Entrando…», Catálogo en la barra, «Saltar al contenido», «Sin monto asignado», Ayuda sin formulario y «Salir» visible en 1280×800.

## Tercera ronda: hallazgos bajos pendientes

| Hallazgo | Corrección | Comprobado en local |
|---|---|---|
| El contador «bajo mínimo» no respetaba la búsqueda | `Inventario.tsx` cuenta solo lo que coincide con la búsqueda y la categoría (agotados incluidos) | «amarre» → «1 material», sin «bajo mínimo» |
| Faltaban datos de ejemplo en Herramientas, Niveles y frentes y Expediente | Nuevo `supabase/seed/03_demo_complemento.sql` (repetible): 3 frentes con monto ($9,500 en total), 5 herramientas (1 prestada, 1 en mantenimiento), 3 documentos y 3 imprevistos, todo «(ficticio)». `subir-fotos-demo.mjs` sube un PDF «DOCUMENTO FICTICIO» por documento. Lo cargan `db:reset` y `cargar-demo-nube.ps1` | Las tres pantallas muestran los datos; la descarga del PDF responde 200 |
| Advertencia `HydrateFallback` en la consola | `hydrateFallbackElement` con el indicador de carga en la ruta con sesión | No aparece al abrir una pantalla por enlace directo |
| (Extra) Error «two children with the same key» en Presupuesto | `Imprevistos` y `PresupuestoFrentes` usaban la misma `key` (id del proyecto) | Sin errores en la consola |

En la nube aún no hay frentes, herramientas, documentos ni imprevistos: hay que correr el complemento y subir los PDF al publicar.

### Publicación de la tercera ronda (10/12/2026)

- `03_demo_complemento.sql` corrido en la nube: 3 frentes con monto, 5 herramientas (1 préstamo), 3 documentos y 3 imprevistos.
- `subir-fotos-demo.mjs`: 3 PDF de relleno subidos al bucket `expediente` (las fotos de comprobantes ya existían).
- `npm run publicar` desplegó el código.
- Comprobado como invitado en la demo: Herramientas (5, 1 prestada), Niveles y frentes (3), Expediente (3 documentos; la URL firmada devuelve el PDF «DOCUMENTO FICTICIO»), Presupuesto por frente, sin advertencias `HydrateFallback` ni de claves duplicadas.
- En la nube, «Nivel 3» no muestra materiales pedidos: los datos de la nube se cargaron antes de que las requisiciones tuvieran frente. Se corrige solo con `cargar-demo-nube.ps1 -Recargar` (borra y recarga la demo).
