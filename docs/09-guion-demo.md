# Guion de la demo (≈ 20 minutos)

Para el dueño y el área de compras. Todo lo que se ve son **datos ficticios**. El guion se ensayó completo en local el 02/12/2026 con tres «dispositivos» a la vez; los números de abajo salen de ese ensayo.

**Los cuatro objetivos que debe mostrar** (Etapa 7):

1. Entradas y salidas de materiales por proyecto → pasos 2, 4 y 5.
2. Requisiciones con aprobación de Compras → paso 3.
3. Accesos y permisos → pasos 1 y 2, y en todos los demás.
4. Control de costos por proyecto → pasos 6 y 7.

---

## Dispositivos y cuentas

| Dispositivo | Cuenta | Para qué |
|---|---|---|
| **PC, ventana A** (proyectada) | `gerente@demo.test` | Ve todo en vivo: costos, «por revisar», reportes |
| **PC, ventana B** (ventana privada, sin proyectar) | `admin@demo.test`; después `residente@demo.test` | Desactivar (paso 1); pedir material y la segunda salida (pasos 3 y 5) |
| **Teléfono 1** | `bodega@demo.test` | Confirma la compra urgente, recibe la entrada, saca material |
| **Teléfono 2** | `tecnico@demo.test`; después `compras@demo.test` | Ve sin montos y compra en ferretería; luego aprueba la requisición |

La contraseña de demo **no va en este documento**: está en tu gestor de contraseñas (en la nube) o en `supabase/seed/01_usuarios_local.sql` (solo local).

Todo es en el proyecto **DEMO-A · Edificio de oficinas**.

**Valores iniciales** con los datos de demo recién cargados:

| Material | Existencia | Se usa en |
|---|---|---|
| BRK-1P-20 · Breaker 1P 20 A | 6 u (mínimo 20: está **bajo mínimo**) | Paso 2, compra urgente |
| CAB-THHN-8N · Cable THHN #8 negro | Entre 200 y 300 m: cambia en cada recarga* | Pasos 3 y 4, requisición y entrada |
| BRK-2P-50 · Breaker 2P 50 A | 5 u | Pasos 5 y 7, salidas al mismo tiempo y reversión |

La requisición nueva será **REQ-0007** y la compra urgente, la **#3**.

\* Los datos de relleno sacan materiales al azar, así que algunas existencias cambian con cada carga (en la nube salieron 237 m y luego 241 m). El cable no cambia nada del guion: se piden 2 rollos y llega 1. Después de cada `-Recargar`, confirma estos valores en Inventario.

---

## Antes de empezar (30 minutos antes)

- [ ] Datos de demo recién cargados (ver «Después de cada ensayo»).
- [ ] Los 4 dispositivos con sesión iniciada y en DEMO-A. Los teléfonos, con la app **instalada** (ícono en la pantalla de inicio).
- [ ] Teléfonos con batería, brillo alto, sin notificaciones (modo «No molestar»), letra de tamaño normal.
- [ ] Internet probado en los tres dispositivos; un punto de acceso de respaldo en otro teléfono.
- [ ] Dos hojas impresas para fotografiar: **«CCF FICTICIO · DEMO»** y **«TICKET FICTICIO · DEMO»**. Así la cámara se usa de verdad y no aparece ningún documento real.
- [ ] En la PC, ventana A en **Inicio**; ventana B en **Usuarios → Técnico Demo**.
- [ ] Si aparece «Hay una versión nueva de la app», tocar **Actualizar** antes de empezar.

---

## 1. Accesos y permisos (3 min)

1. **Teléfono 2 (Técnico)** abre **Inicio**: ve «Materiales con existencia» y «Movimientos en 7 días», **sin montos**.
2. **PC A (Gerente)** en **Inicio**: ve «Valor en bodega 🔑» y «Consumido 🔑» con el % del presupuesto.
   > *Mensaje:* los montos no se esconden en la pantalla: la base de datos no se los entrega a quien no tiene el permiso «ver costos».
3. **PC B (Admin)** → ficha del Técnico → **Desactivar** → **Sí, desactivar**.
4. **Teléfono 2** toca cualquier sección: aparece **«Tu usuario está desactivado»**.
   > *Mensaje:* los datos se cortan en el momento, aunque tenga la app abierta. Lo que registró se conserva.
5. **PC B** → **Reactivar**. **Teléfono 2** → **Volver a intentar**: vuelve a entrar sin escribir la contraseña.
6. *(Opcional, 30 s)* **PC A** → menú → **Equipo**: cada persona con su rol y sus permisos (ver costos, compras urgentes, ajustes, aprobar requisiciones, exportar).

**Plan B:** si el teléfono no cambia, ciérrale la app y ábrela de nuevo.

## 2. Compra urgente en ferretería (3 min)

1. **Teléfono 2 (Técnico)** → **＋ Registrar** → **Compra urgente**:
   - Dónde: *Ferretería La Demo (ficticio)*.
   - Para qué: «Faltaron breakers 1P para el tablero TD-3».
   - Material: **Breaker 1P 20 A**, **10 u** a **$6.50** (total **$65.00**).
   - Foto: tomar con la cámara la hoja «TICKET FICTICIO».
   - **Registrar compra urgente**.
2. En su pantalla queda **Pendiente**, y **no tiene botones para confirmarla**.
   > *Mensaje:* nadie aprueba su propia compra.
3. **Teléfono 1 (Bodeguero)** → **Compras urgentes**: la #3 apareció sola → **Confirmar**.
4. El Teléfono 2 pasa a **Confirmada** en vivo. El breaker sube de **6 u a 16 u** en Inventario.

**Plan B:** si la cámara falla, elegir una foto de la galería; la app la comprime a menos de 1 MB.

## 3. Requisición con aprobación de Compras (4 min)

1. **PC B**: **Salir** y entrar como **Residente** → **Requisiciones** → **Nueva** (o **＋ Registrar → Requisición a Compras**):
   - Título: «Cable #8 para acometida nivel 2».
   - Material: **Cable THHN #8**, **2 rollos** (la unidad «rollo» ya viene puesta).
   - **Enviar a Compras**.
2. **PC A (Gerente)** en **Requisiciones**: aparece **REQ-0007 · Enviada** sin recargar.
3. **Teléfono 2**: **Salir** y entrar como **Compras** → **Requisiciones** → filtro **Por aprobar o comprar** → REQ-0007 → **Aprobar**.
4. Ahí mismo → **Registrar orden de compra**:
   - OC: `OC-DEMO-0201`.
   - Proveedor: *Distribuidora Eléctrica Ejemplo (ficticio)*.
   - 2 rollos a **$142.50** (total **$285.00**).
   - **Guardar orden de compra**.
5. **PC A** abre REQ-0007: está **Comprada**, con el precio 🔑 y «recibido 0 · falta 2 rollos».
   > *Mensaje:* solo Compras aprueba. Ni el administrador puede hacerlo. Todo queda en el «Seguimiento».

## 4. Entrada con diferencia (3 min)

1. **Teléfono 1 (Bodeguero)** → REQ-0007 → **Registrar entrada de la OC**. El proveedor y el material ya vienen llenos.
   - Cantidad: **1** rollo (llegó solo uno).
   - Número de documento: **5521**. «CCF» ya está elegido: escribe solo el número.
   - Foto: tomar la hoja «CCF FICTICIO».
   - La app avisa «No coincide con lo pendiente de la OC: la entrada quedará para revisión del gerente». → **Guardar entrada**.
2. **PC A (Gerente)**: «Por atender» sube de 2 a 3 y **Movimientos** muestra el contador **2**, sin recargar.
3. **PC A** → la entrada nueva → se ve la foto → **Marcar revisada** con una nota.
   > *Mensaje:* el inventario ya se actualizó. La diferencia no se pierde: el gerente la revisa, y la requisición sigue con «falta 1 rollo».

## 5. Dos salidas al mismo tiempo (2 min)

1. **Teléfono 1 (Bodeguero)** y **PC B (Residente)** → **＋ Registrar → Salida**:
   - Quién retira: *Técnico Demo*.
   - Para qué: «Tablero TD-5» y «Tablero TD-6».
   - **Breaker 2P 50 A**, **4 u** en los dos (hay 5).
2. Contar «1, 2, 3» y tocar **Confirmar salida** a la vez.
3. Una se guarda. La otra muestra **«Stock insuficiente de Breaker 2P 50 A: hay 1 u y se intenta sacar 4 u»**, y su formulario ya dice «disponible 1 u».
   > *Mensaje:* la existencia nunca queda negativa, ni con dos personas sacando lo mismo en el mismo segundo.

## 6. Costos del proyecto (4 min) — PC A

1. **Inicio**: consumido contra presupuesto, valor en bodega y el aviso de líneas con costo estimado.
2. **Reportes → Costos por proyecto 🔑**: los tres proyectos; tocar DEMO-A para el detalle por material.
3. **Reportes → Consumo por proyecto** → **DEMO-C (archivado)**: «Cerrado el …: este es su consumo final».
4. **Exportar a Excel** en cualquiera: se abre en Excel con los mismos filtros, fechas y formato en dólares.
   > *Mensaje:* sin «ver costos» no aparece el reporte de costos; sin «exportar» no hay botón de Excel.

## 7. Corregir sin borrar (1 min) — PC A

1. **Movimientos** → la salida del paso 5 → **Revertir…**.
   - Motivo: «Se registró con la cantidad equivocada».
   - **Confirmar reversión**.
2. Aparece «Reversión #… · Revierte a Salida #…» y la existencia vuelve.
3. En **Inventario → Breaker 2P 50 A** (kardex) se ven los dos movimientos.
   > *Mensaje:* nada se edita ni se borra; cada corrección queda con quién, cuándo y por qué. La base guarda además una bitácora completa. Hoy se consulta en Supabase; la pantalla de bitácora es de la Fase 2.

---

## Preguntas probables

- **¿Funciona sin internet?** Abre y muestra «Sin conexión», pero no registra nada hasta que vuelve la señal. Así nunca hay dos versiones del inventario.
- **¿Cuánto cuesta?** En la demo, USD 0: planes gratuitos de Supabase y Cloudflare. Sus límites hay que verificarlos al pasar a uso real.
- **¿Se pueden cargar nuestros materiales?** Sí, la carga inicial desde Excel es de la Fase 2. En la demo los datos vienen cargados.
- **¿Herramientas y préstamos?** La base ya lo soporta; las pantallas son de la Fase 2.

## Después de cada ensayo

El ensayo deja registros nuevos: requisición, entrada, salidas, compra y reversión. Antes de la demo hay que volver a los datos iniciales.

- **Local:** `npm run db:reset` y luego `npm run db:fotos-demo`.
- **En la nube:** `pwsh -File scripts\cargar-demo-nube.ps1 -Recargar` (conserva usuarios y contraseña). Si no da tiempo, el guion funciona igual con otros números (REQ-0008, existencias distintas): ajusta las cantidades del paso 5 a «más de la mitad de lo que hay».
