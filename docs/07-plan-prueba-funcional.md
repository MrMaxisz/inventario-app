# Etapa 7 · Plan de la prueba funcional

## Objetivo

Una demo que el dueño revisará con el área de compras. Debe mostrar:

1. Entradas y salidas de materiales por proyecto.
2. Requisiciones con aprobación de Compras.
3. Cómo funcionan los accesos y permisos.
4. Control de costos por proyecto.

**Ya está hecho:** la base de datos completa (Etapa 3), probada con 84 pruebas y la de salidas simultáneas. Por eso la demo solo necesita las pantallas, los datos de ejemplo y el despliegue.

**Supuestos:** una sola persona, 15 a 20 horas por semana. Son estimaciones, no compromisos.

---

## 1. Qué entra en la primera versión (demo)

| Módulo | Qué incluye | Objetivo |
|---|---|---|
| Acceso | Inicio de sesión, restablecer contraseña, selector de proyecto, indicador «En línea / Sin conexión» | 3 |
| Usuarios y equipos | Invitar, desactivar al instante y enviar enlace de contraseña (Edge Function). Equipo del proyecto con rol y los 5 permisos | 3 |
| Inventario | Existencias en unidad base y presentación, bajo mínimo, ficha del material y kardex | 1 |
| Entradas | Con o sin requisición, foto de factura comprimida, aviso y revisión por diferencia con la OC | 1 |
| Salidas | Salida, devolución, traslado y ajuste. Stock no negativo, también al mismo tiempo | 1 |
| Compras urgentes | Registrar con foto del recibo, confirmar o aprobar, rechazar con motivo | 1 |
| Movimientos | Lista con filtros, detalle con foto, revertir con motivo, marcar revisada | 1 y 3 |
| Requisiciones | Crear, enviar, aprobar o rechazar (Compras), registrar compra con OC y precios, recepción automática | 2 |
| Inicio y costos | Tablero: consumido contra presupuesto, valor en bodega, por atender, últimos movimientos | 4 |
| Reportes | Existencias, movimientos por fechas, consumo por proyecto (incluido uno archivado), costos por proyecto. Exportar a Excel | 4 |
| PWA y tiempo real | Ícono en el teléfono, actualización en vivo, aviso sin conexión | todos |
| Datos de demo | Usuarios ficticios por rol, 3 proyectos (uno archivado), unos 40 materiales y 2 meses de movimientos | todos |
| Anti-pausa | Tarea programada de GitHub Actions para que Supabase no pause el proyecto de demo | — |

## 2. Qué queda para después

**Fase 2: antes del piloto en obra (≈ 48 h + piloto)**

| Pendiente | Horas | Por qué después |
|---|---|---|
| ~~Herramientas: lista, ficha, solicitudes desde la app, entregar y asignar, devolver, historial~~ **Hecho el 05/12/2026** (sección Herramientas del proyecto; sin QR, a pedido de la empresa) | 12 | La base ya lo soporta; no es uno de los 4 objetivos de la demo |
| ~~Carga inicial desde Excel (plantilla, vista previa, errores)~~ **Hecho el 04/12/2026** (＋ Registrar → Carga inicial desde Excel) | 8 | En la demo los datos vienen cargados |
| ~~Catálogo en la app (materiales, unidades, proveedores, SKU)~~ **Hecho el 03/12/2026** (`/catalogo`) | 10 | En la demo viene cargado |
| ~~Cerrar proyecto (lista de verificación, archivar, reabrir)~~ **Hecho el 05/12/2026** (Cerrar proyecto, en el menú del proyecto) | 5 | La demo trae un proyecto ya archivado con su reporte |
| ~~Mi cuenta y 2FA para administradores~~ **Hecho el 05/12/2026** (Mi cuenta: datos, contraseña, 2FA, proyectos y cerrar sesión en todos lados) | 5 | No es crítico para la demo |
| ~~Respaldo semanal con `pg_dump` a repositorio privado~~ **Hecho el 05/12/2026** (GitHub Actions, cifrado, 90 días; ver `12-respaldos.md`; falta configurar los secretos) | 3 | Necesario antes de datos reales |
| Correo SMTP de la empresa y correos en español (**plantillas en español hechas el 05/12/2026**; falta el SMTP, que depende de los datos de la empresa: ver `13-correos.md`) | 2 | En la demo los usuarios se crean antes |
| Cuentas a nombre de la empresa y paso del proyecto (**guía y código listos el 05/12/2026**, ver `14-cuentas-empresa.md`; faltan las cuentas, que crea la empresa) | 3 | Cuando la empresa apruebe |
| Piloto en una obra: capacitación y correcciones | 20 a 30 | Depende de lo que salga en el uso real |

**Fase 3: presupuesto y compras** (pedido tras la demo):

| Pendiente | Estado |
|---|---|
| Presupuesto por partidas: materiales, mano de obra e indirectos; máximo de compras por partida, que solo avisa | **Hecho el 06/12/2026** (sección Presupuesto; migración 17) |
| Ajustar al flujo real de la empresa: estudio de costos, presupuesto general y límites por partida | Pendiente de la reunión de levantamiento con la empresa |
| Ejecución real de mano de obra e indirectos (planillas, subcontratos) | Por decidir |
| Integración con contabilidad | Por decidir |

**Mejoras opcionales**, si la empresa las pide:

- Alertas por correo (stock bajo, préstamos vencidos, solicitudes de herramientas).
- Transferencias entre proyectos con confirmación del destino, y bodega central.
- Firma en pantalla, conteo cíclico, reportes en PDF.
- Mantenimiento de herramientas y dominio propio de la empresa.

---

## 3. Orden de desarrollo y tiempos

El orden sigue las dependencias: primero lo que todo usa (acceso, datos de demo); luego lo que mueve stock; después lo que lo resume (costos y reportes).

| # | Tarea | Horas | Resultado |
|---|---|---|---|
| 0 | Repo, Vite + React + TypeScript + Tailwind, proyecto Supabase, migraciones, tipos generados, publicación automática en Cloudflare Pages | 6 | La app vacía ya se publica en `*.pages.dev` |
| 1 | Verificar la base en Supabase real: RLS con Auth real, Storage y Realtime | 4 | Las pruebas de la Etapa 3 confirmadas en la nube |
| 2 | Base de la app: sesión, diseño celular y PC, selector de proyecto, permisos del usuario, «sin conexión», mensajes de error en español | 14 | Se navega con permisos reales |
| 3 | Datos de demostración (script ficticio y repetible) | 8 | Pantallas con datos creíbles desde el inicio |
| 4 | Inventario, ficha de material y kardex | 10 | **Hito 1** |
| 5 | Entrada (con OC y foto), salida, devolución, traslado y ajuste | 18 | |
| 6 | Movimientos: detalle, revertir, revisar | 6 | |
| 7 | Compras urgentes | 8 | **Hito 2** |
| 8 | Requisiciones (flujo completo) | 14 | |
| 9 | Inicio y costos | 10 | |
| 10 | Reportes y exportar a Excel | 8 | **Hito 3** |
| 11 | Usuarios y equipos (Edge Function y pantalla de permisos) | 12 | |
| 12 | PWA, tiempo real y anti-pausa | 5 | |
| 13 | Pruebas en iPhone, Android y PC; guion y ensayo de la demo | 10 | **Demo** |
| | **Total** | **133 h** | |

### Calendario (plan base ≈ 17 h por semana)

| Semana | Trabajo | Hito |
|---|---|---|
| 1 | Tareas 0, 1 y mitad de 2 | |
| 2 | Resto de 2 y tarea 3 | Login con datos de demo publicado |
| 3 | Tarea 4 e inicio de 5 | **Hito 1:** inventario y kardex en el celular |
| 4 | Fin de 5 y tarea 6 | |
| 5 | Tarea 7 e inicio de 8 | **Hito 2:** entradas, salidas y compras urgentes. Mini-demo interna para recoger comentarios |
| 6 | Fin de 8 y tarea 9 | |
| 7 | Tarea 10 e inicio de 11 | **Hito 3:** requisiciones, costos y reportes |
| 8 | Fin de 11, tareas 12 y 13 | **Demo con el dueño y Compras** |

- **Rango:** 7 semanas a 20 h por semana; unas 9 a 15 h por semana.
- **Feriados de fin de año:** probablemente alarguen el calendario 1 o 2 semanas.
- **Con Claude escribiendo el código:** la escritura se acorta. Revisar, probar en teléfonos reales, preparar datos y ensayar la demo casi no se acortan; por eso no bajé las horas.

---

## 4. Guion propuesto para la demo (≈ 20 minutos)

> El guion detallado y ensayado, con cuentas, cantidades y plan B, está en [09-guion-demo.md](09-guion-demo.md). Cambia el orden de los pasos para no cambiar tantas veces de cuenta en los teléfonos.

Tres dispositivos: PC con el **Gerente** (proyectada), teléfono 1 con el **Bodeguero**, teléfono 2 con **Compras** o el **Técnico**.

1. **Accesos (3 min).** Ingresa el técnico: ve cantidades, pero no montos. Ingresa el gerente: ve costos. El admin desactiva a un usuario y en su teléfono deja de ver datos al instante.
2. **Requisición (4 min).** El residente pide 2 rollos de cable. Compras la aprueba desde el teléfono y registra la OC con su precio. En la PC se ve cambiar el estado en vivo.
3. **Entrada (3 min).** El bodeguero recibe 1 de 2 rollos con foto de la factura. La entrada queda marcada y al gerente le aparece «por revisar» sin recargar.
4. **Salida simultánea (2 min).** Dos teléfonos sacan al mismo tiempo más de lo que hay. Uno se guarda y el otro recibe «Stock insuficiente: hay X m».
5. **Compra urgente (3 min).** El técnico registra una compra de ferretería con foto. No puede confirmarla él mismo; el bodeguero la confirma y el stock sube.
6. **Costos (4 min).** Tablero con consumido contra presupuesto, reporte por proyecto, un proyecto archivado con su consumo final y exportar a Excel.
7. **Errores (1 min).** Se revierte un movimiento con motivo. Queda visible en el kardex y en la bitácora; nada se borra.

## 5. Riesgos y cómo los manejo

| Riesgo | Mitigación |
|---|---|
| Límites del plan gratuito de Supabase o Cloudflare (verificar los vigentes) | La demo usa poco; se revisan los límites al crear los proyectos |
| Supabase pausa el proyecto por inactividad (por ejemplo, en los feriados) | La tarea anti-pausa se adelanta a la semana 1 (es menos de 1 hora) |
| El correo integrado de Supabase tiene pocos envíos por hora | Los usuarios de demo se crean antes; en vivo se muestra una sola invitación |
| Cámara y PWA en iPhone | Probar en un iPhone real desde el Hito 1; la foto usa el selector de archivos estándar |
| Señal débil el día de la demo | Probar con datos móviles; llevar un punto de acceso de respaldo |
| Cambios de alcance después de la mini-demo | Lo nuevo va a la Fase 2, salvo que reemplace algo de igual tamaño |

## 6. Lo que necesito antes de empezar la Etapa 8

1. **Cuentas:** confirmar que la demo va en tus cuentas de GitHub, Supabase y Cloudflare (supuesto de la Etapa 1).
2. **Fecha tentativa** de la demo, para ajustar el calendario.
3. **Un iPhone y un Android** para las pruebas desde el Hito 1.
