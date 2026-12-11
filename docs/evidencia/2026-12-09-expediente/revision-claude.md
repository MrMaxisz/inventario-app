# Revisión de Claude — Bloque 5: expediente, precios pagados, imprevistos y aviso de nivel

Fecha: 09/12/2026 · Rama: `fase-4-cierre` · Brief: `docs/handoff/08-codex-expediente-imprevistos.md`

## Resultado

**Hecho**, con cinco ajustes propios (abajo).

| Verificación | Resultado |
|---|---|
| `npm run db:reset` | OK (migración `20261209000100` sobre base limpia) |
| `npm run db:tipos` | Regenerados desde la base local |
| `npm run db:pruebas` | 0 fallas en los 7 archivos; `60_pruebas_expediente.sql` agrega 35 verificaciones |
| `npm run typecheck` | Sin errores |
| `npm run build` | OK |

El parche venía con los delimitadores `$$` correctos. El único cambio a `pruebas/00_stub_supabase.sql` agrega columnas (`owner_id`, `metadata`) que el Storage real ya tiene.

## Prueba en navegador (localhost, usuarios `*@demo.test`)

1. **Residente**
   - Inicio muestra «Últimos documentos» y «Niveles con todo el material recibido». Esta tarjeta sale vacía porque el único frente completo de la demo se completó en octubre, fuera de los 14 días.
   - En Expediente subió una planilla CSV con período, y quedó listada.
   - La descarga genera una URL firmada que devuelve el archivo con su nombre original (se interceptó el enlace para no guardar nada en disco).
2. **Gerente**
   - En Presupuesto ve la Proyección al cierre y las cifras cuadran: 1,763.85 + 565.90 + 0 + 185.00 = 2,514.75.
   - Registró un imprevisto de $120 en Nivel 3: la proyección y la tabla por frente se actualizaron en el momento.
   - «Marcar resuelto» con nota lo sacó de los abiertos.
   - El reporte final de Cerrar proyecto lista los imprevistos por estado.
3. **Catálogo, como gerente.** «Precios pagados» muestra el último precio, el mínimo, el máximo, el promedio ponderado y la tabla con proyecto, proveedor, requisición y OC.
4. **Bodega.** En Expediente solo puede descargar: no tiene «Subir documento» ni «Quitar». No tiene el enlace a Presupuesto y en el catálogo no aparece «Precios pagados» ni ningún monto.
5. **Transporte.** El menú sigue siendo Inicio y Por recoger. Por URL, el Expediente responde «No tienes acceso al expediente».
6. **Niveles y frentes.** Muestra la etiqueta «Material completo» en Nivel 3 (ficticio).
7. **Teléfono (375 px).** El Expediente se ve en tarjetas, sin desborde horizontal.

## Ajustes de Claude

1. **Sin presupuesto, la proyección decía «sobrecosto».** Con las partidas en $0, la tarjeta anunciaba «terminarías con $2,514.75 de sobrecosto». Ahora muestra el gasto proyectado y pide cargar el monto de materiales en las partidas. Lo mismo en el reporte final, que además mostraba «Presupuesto $25,000» (el presupuesto general) junto a un saldo negativo calculado contra partidas.
2. **Tamaño de archivo.** Se mostraba «0.07 KB». Ahora se muestra en B, KB o MB.
3. **Nombre propuesto al subir.** Se proponía el nombre del archivo con extensión y guiones. Ahora se propone sin extensión y con espacios.
4. **Mensaje de archivo faltante.** Decía «La foto no se encontró…» también para documentos. Ahora dice «el archivo».
5. **Número de requisición en Precios pagados.** Se mostraba «2». Ahora muestra «REQ-0002».

## Pendiente o para decidir

- **Documentos de ejemplo sin archivo.** Los dos documentos de la demo son fichas sin archivo: «Descargar» muestra «el archivo no se encontró en el almacenamiento». En la nube conviene subir un par de archivos reales de ejemplo o quitar esas fichas.
- **Regla provisional de «nivel completo».** Hoy significa «todo lo comprado para ese nivel ya se recibió». Falta decidir el sábado qué evento confirma de verdad el cierre de un nivel. La regla está en una sola función, `interno.frente_material_completo`.
- **Cuota de almacenamiento.** El límite de 10 MB por archivo es una decisión de la app. La cuota total de almacenamiento del plan de Supabase está **por verificar** antes de que suban planillas reales.
- **Preguntas nuevas para el sábado:**
  - ¿Quién puede quitar documentos? Hoy pueden quien lo subió, el gerente y el admin.
  - ¿Los imprevistos los registra también el residente sin «ver costos»? Hoy no puede.
- **Publicación.** No está publicado en la nube.
