# Informe de implementación del brief 08

Fecha de entrega del bloque: 9 de diciembre de 2026. Rama base: `fase-4-cierre`.

## Entrega

- **Expediente.** Bucket privado con límite de 10 MB por archivo, permisos por proyecto, carga y descarga con nombre original. Búsqueda, filtros, documentos recientes y retiro lógico con motivo y bitácora. Los proyectos archivados admiten consulta.
- **Precios pagados.** El catálogo muestra hasta 100 líneas de entradas vigentes con costo, incluso de proyectos archivados. El resumen de 12 meses pondera por cantidad y cuenta compras por movimiento. Se mantienen las etiquetas «estimado» y «archivado».
- **Imprevistos y cierre.** Registro, edición y cierre con nota según rol y permiso de costos. El presupuesto muestra el gasto proyectado, el ahorro o sobrecosto y las líneas sin precio. El reporte final incluye los totales por estado y el saldo de materiales.
- **Material completo.** Aviso en Inicio y etiqueta en Niveles y frentes. La definición provisional vive en `interno.frente_material_completo`.
- Se actualizaron la ayuda, la matriz de permisos y la documentación de datos y flujos. DEMO-A tiene dos fichas de documentos ficticios, tres imprevistos y un frente completo.

## Decisiones de implementación

- La proyección toma asignado, ejecutado y comprometido de `estado_partidas`. Reutiliza el cálculo vigente por frente para lo pendiente de comprar y las líneas sin precio. Se extrajo ese cálculo a una función interna. PostgreSQL exige recrear la RPC por frente para agregar una columna de salida. Se conserva el argumento de entrada, el control de acceso y los permisos de ejecución. [PostgreSQL](https://www.postgresql.org/docs/17/sql-createfunction.html)
- El catálogo usa el costo unitario base que quedó registrado en cada línea de entrada. Una entrada con varias líneas para el mismo material aporta cada cantidad al promedio y cuenta como una compra.
- El expediente comprueba proyecto, ruta, propietario, MIME y tamaño contra los metadatos de Storage. Si falla el registro tras subir el archivo, se puede reintentar desde el mismo formulario. Los enlaces firmados duran 60 segundos. La recarga de la lista cada 30 segundos también cubre el retiro lógico para otros usuarios cuando RLS oculta la fila actualizada. [Acceso a Storage](https://supabase.com/docs/guides/storage/security/access-control)
- El seed SQL deja las fichas «Planilla semanal (ficticio)» y «Plano de canalización (ficticio)» visibles en la lista. Esas fichas carecen de PDF descargable. Una carga real desde el formulario guarda el contenido mediante la API de Storage. [Esquema de Storage](https://supabase.com/docs/guides/storage/schema/design)
- Se consultó la cuota pública de almacenamiento por plan. Queda por confirmar el plan contratado para el proyecto de la empresa antes de publicar. [Precios de Storage](https://supabase.com/docs/guides/storage/pricing)

## Verificación

- Se aplicaron las 23 migraciones sobre PostgreSQL local 17.12 en una base aislada con el simulador de Auth y Storage del repositorio. Pasaron las seis suites SQL, incluidas las 35 comprobaciones nuevas. La prueba concurrente rechazó la segunda salida y dejó 70 m de saldo.
- Se cargó el seed de datos con perfiles de demostración en otra base aislada. Resultado en DEMO-A: dos fichas, tres imprevistos y un frente completo.
- TypeScript pasó para la aplicación y la configuración con definiciones temporales derivadas del catálogo migrado. Vite completó la compilación de producción desde la copia. El archivo `src/lib/database.types.ts` se regenera con `db:tipos` al aplicar el parche.
- Se comprobó que las funciones de la migración abren y cierran con `$$`, y que el parche aplica limpiamente sobre la rama base.
- Quedan por hacer la prueba de carga y descarga contra el servicio local de Storage, la comprobación del aviso en dos sesiones Realtime y la revisión de navegador, móvil y teclado. Las comprobaciones SQL de Storage usaron el simulador.

## Pregunta abierta

¿Qué evento debe confirmar el cierre del nivel cuando se reemplace la regla provisional de material recibido?
