# Informe Codex · Niveles y frentes

8 de diciembre de 2026 · Rama `fase-4-niveles-frentes`

La implementación se preparó sobre `5a7a76e` en una copia de trabajo de la rama. Windows devolvió «Acceso denegado» al escribir en los directorios existentes del proyecto, incluidos `src/`, `pruebas/` y `supabase/migrations/`. El parche incluye todos los cambios y este informe en la ruta que pide el brief. `git apply --check --whitespace=error` pasó en la rama actual. Al intentar aplicarlo, Git recibió `Permission denied`. La revisión automática bloqueó eliminar `.codex-verificacion/`, la carpeta temporal de compilación.

## Archivos cambiados

| Archivos | Cambio |
|---|---|
| `supabase/migrations/20261208000100_frentes.sql` | Agrega los frentes, las referencias opcionales, la validación por proyecto, la protección contra el borrado, RLS, auditoría y tiempo real. Actualiza las RPC de salida y devolución, el kardex y la consulta de consumo por frente. |
| `src/lib/database.types.ts` | Incorpora la tabla, las relaciones, el campo del kardex y las firmas RPC correspondientes a la migración. |
| `src/frentes/Frentes.tsx`, `src/frentes/api.ts`, `src/frentes/SelectorFrente.tsx` | Implementan la administración, la consulta de materiales y el selector reutilizable de frentes. |
| `src/App.tsx`, `src/layout/ProyectoLayout.tsx`, `src/lib/useCambiosEnVivo.ts` | Agregan la ruta y la entrada del menú del proyecto. Refrescan las consultas al cambiar un frente. |
| `src/registrar/NuevaSalida.tsx`, `src/requisiciones/EditarRequisicion.tsx`, `src/registrar/LineasMaterial.tsx` | Permiten seleccionar un frente para la salida o devolución y guardar un frente por línea de requisición. |
| `src/registrar/NuevaEntrada.tsx`, `src/requisiciones/DetalleRequisicion.tsx` | Identifican el frente de cada línea y permiten volver a agregar una línea de la orden de compra cuando el mismo material figura en otro frente. |
| `src/movimientos/DetalleMovimiento.tsx`, `src/inventario/Material.tsx`, `src/reportes/Movimientos.tsx` | Muestran el frente del movimiento en su detalle, el kardex y el reporte, incluida la columna de Excel. |
| `pruebas/20_pruebas_frentes.sql`, `pruebas/correr_pruebas.sh` | Agregan 17 comprobaciones al corredor, entre ellas el rechazo entre proyectos, los permisos por rol, la protección del historial y el saldo de consumo. El corredor propaga errores de migración. |
| `src/ayuda/contenido.tsx`, `docs/03-modelo-de-datos.md`, `docs/04-matriz-de-permisos.md`, `docs/05-flujos.md` | Explican dónde configurar y elegir frentes, quién tiene acceso y cómo se calcula el seguimiento. |

## Verificación

| Comando | Resultado |
|---|---|
| `npm run typecheck` | El entorno denegó ejecutar `npm.cmd`. Verificación equivalente con TypeScript 5.9.3 en la copia de trabajo. Cero diagnósticos en `tsconfig.app.json` y `tsconfig.node.json`. |
| `npm run build` | El entorno denegó ejecutar `npm.cmd`. La API de Vite compiló con la configuración del proyecto y generó 52 salidas del paquete, incluido el módulo de frentes. Se verificaron `dist/index.html` y `dist/sw.js`. |
| `npm run db:reset` | Bloqueado. El CLI local encontró `EPERM` al escribir su archivo temporal y Windows denegó ejecutar Docker Desktop. |
| `npm run db:pruebas` | Bloqueado. La ejecución directa de `bash pruebas/correr_pruebas.sh` se detuvo con `docker: command not found`. `bash -n` validó la sintaxis del corredor actualizado. Quedan pendientes las pruebas SQL nuevas y existentes, incluida la de concurrencia. |
| `npm run db:tipos` | Bloqueado por el acceso a npm y a Supabase local. Se actualizaron los tipos a mano a partir de la migración y el archivo existente. Queda pendiente contrastarlos con el generador local. |

La prueba SQL del flujo verifica 100 m pedidos, 40 m salidos y 60 m pendientes después de la aprobación y la salida parcial. También verifica que una reversión compense la salida original y que una devolución de 5 m deje 35 m salidos y 65 m pendientes en el frente desactivado. La ejecución del flujo en navegador y la comprobación de Excel quedan pendientes.

## Decisiones

- El nombre, tipo y orden se administran por proyecto. La edición está disponible para administrador, gerente y residente en proyectos activos. El equipo puede consultar el historial de un proyecto archivado.
- La ubicación en obra sigue como detalle libre. La devolución permite elegir un frente para descontar su consumo. Una reversión toma el frente del movimiento original.
- El historial conserva las referencias a frentes inactivos y muestra su nombre vigente. Las líneas existentes conservan su selección inactiva al editar un borrador. Al copiar una requisición rechazada se conservan las selecciones activas.
- El pendiente conserva su signo. La pantalla muestra el porcentaje cuando hay pedido y limita la barra al rango de 0 a 100 %. Cuando el pedido es cero, indica «Sin pedido».

## Preguntas abiertas

- ¿Cómo quiere registrar la empresa las devoluciones recibidas después de desactivar el frente correspondiente?
- ¿Los reportes futuros deben conservar el nombre que tenía el frente cuando se hizo el movimiento?
