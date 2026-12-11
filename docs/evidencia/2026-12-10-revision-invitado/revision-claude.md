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
