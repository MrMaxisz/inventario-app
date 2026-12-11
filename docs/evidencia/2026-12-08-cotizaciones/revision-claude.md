# Revisión de Claude · Cotizaciones y comparativo

8 de diciembre de 2026 · Rama `fase-4-cotizaciones`

## Lo que hice con la entrega de Codex

- Apliqué `06-codex-cotizaciones.patch` (el sandbox no dejó escribir en `src`).
- Regeneré `src/lib/database.types.ts` con `npm run db:tipos`, en lugar de usar los tipos escritos a mano.
- Corregí dos supuestos de `pruebas/40_pruebas_cotizaciones.sql`. Las funciones estaban bien:
  - `10_pruebas_flujos.sql` deja desactivado al técnico de prueba. La prueba ahora lo reactiva dentro de su transacción.
  - `pruebas.usuario()` borra los claims del JWT. El admin de prueba tiene 2FA, así que antes de su verificación se vuelve a poner `aal2`.

## Resultados

- `db:reset` aplica las migraciones sin errores.
- `db:pruebas`: 203 + 220 + 234 + **254** verificaciones, 0 fallas.
- typecheck y build pasan.

## Prueba en el navegador (local)

Con `compras@demo.test`, en DEMO-A, sobre la REQ-0004 (2 líneas), aprobada para la prueba:

1. **Cotizaciones cargadas:**
   - A, Distribuidora: $30 y $60 por caja, hay que recoger, viaje de $15.
   - B, Ferretería: $35 y $65, crédito de 30 días, entrega en 2 días, transporte incluido.
   - C, Iluminación: solo la primera línea, a $25.
2. **Comparativo:**
   - Totales: A $195.00 (marcada «Más barata»), B $205.00, C $100.00 con «Cotiza 1 de 2 líneas». Así C no puede ser la más barata.
   - Cada línea resalta su menor precio y «No cotizó» se muestra donde corresponde.
3. **Elección:** al elegir B pide el motivo y no confirma sin él. Con el motivo, B queda «Elegida».
4. **Orden de compra:** llega con Ferretería, $35 y $65, total $205.00, y el aviso «Precios de la cotización elegida…». Al guardarla:
   - la requisición pasa a Comprada con `cotizacion_id` vinculado;
   - `material_proveedores` queda con $35 y $65 por caja y la fecha de hoy.
5. **Solo lectura:** después de comprar, el comparativo no muestra «Elegir» ni «Agregar cotización».
6. **Residente:** no ve la sección ni ningún monto en esa requisición.

## Observaciones menores (no bloquean)

- Si no se llena la entrega, el comparativo dice «Entrega en 0 días».
- Preguntas para la validación del sábado, ya anotadas en el informe de Codex:
  - ¿La elección la autoriza alguien además de Compras?
  - ¿Se adjunta el PDF o la foto de la oferta?
