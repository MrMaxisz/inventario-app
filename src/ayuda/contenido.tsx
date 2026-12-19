import type { ReactNode } from 'react';
import type { RolProyecto } from '../lib/supabase';

/** Una tarea paso a paso de la guía. «roles» vacío = la puede hacer cualquiera. */
export type Tarea = { id: string; titulo: string; quien: string; roles: RolProyecto[]; pasos: ReactNode[]; nota?: ReactNode };

// Solo lo que la app ya hace. Si cambia una pantalla, actualiza aquí el paso.
export const TAREAS: Tarea[] = [
  {
    id: 'consultar',
    titulo: 'Consultar existencias',
    quien: 'Equipo con acceso a Inventario',
    roles: ['compras', 'gerente', 'bodeguero', 'residente', 'tecnico', 'lectura'],
    pasos: [
      <>Abre el proyecto y toca <b>Inventario</b>.</>,
      'Busca el material por código o descripción. Los que están bajo el mínimo aparecen marcados.',
      <>Toca un material para ver su <b>kardex</b>: cada entrada y salida, con quién la hizo y cuándo.</>,
    ],
  },
  {
    id: 'recoger',
    titulo: 'Ver qué recoger y marcarlo',
    quien: 'Transporte, bodeguero y residente',
    roles: ['transporte', 'bodeguero', 'residente'],
    pasos: [
      <>Abre <b>Por recoger</b> en el proyecto.</>,
      'Busca el número de la orden de compra, el proveedor y su teléfono. Revisa si hay que recoger o si el proveedor lo entrega.',
      'Ubica cada material por su código, descripción y cantidad pendiente. Si aparece el nombre del proveedor, úsalo para cotejar su hoja de entrega.',
      <>Toca <b>Marcar recogido</b> en la requisición. Puedes agregar una nota o una foto de la hoja de entrega.</>,
    ],
    nota: 'Si la entrega es parcial, puedes registrar otra recolección. Bodega actualiza el pendiente cuando registra la entrada.',
  },
  {
    id: 'entrada',
    titulo: 'Recibir material y anotar diferencias',
    quien: 'Bodeguero y residente',
    roles: ['bodeguero', 'residente'],
    pasos: [
      <>Toca <b>＋ Registrar → Entrada de material</b>.</>,
      'Si viene de una requisición ya comprada, elígela: se cargan la orden de compra, el proveedor y lo pendiente. Si no, elige el proveedor y escribe el número de factura, CCF u OC.',
      'Coteja cada línea con la hoja de entrega. Usa el nombre del proveedor si aparece y escribe la cantidad que recibiste y su unidad.',
      <>Si la cantidad cambia, indica el tipo de diferencia. También puedes tocar <b>Hay una diferencia</b> para registrar daños, otro material u otra observación. Puedes copiar el texto de la hoja y agregar una nota.</>,
      'Toma la foto de la factura y guarda.',
    ],
    nota: <>La entrada con diferencias queda <b>«Por revisar»</b> para el supervisor general y Compras. El residente ve el material de sus requisiciones en <b>Llegó material</b>, en Inicio.</>,
  },
  {
    id: 'salida',
    titulo: 'Registrar una salida, devolución o traslado',
    quien: 'Bodeguero y residente',
    roles: ['bodeguero', 'residente'],
    pasos: [
      <>Toca <b>＋ Registrar</b> y elige <b>Salida a obra</b>, <b>Devolución de obra</b> o <b>Traslado</b>.</>,
      'Agrega los materiales: la pantalla muestra lo disponible en ese momento.',
      'En una salida, indica quién retira y para qué. Si aplica, elige el nivel o frente y anota la ubicación en obra, como el local o circuito.',
      'Guarda. El saldo se actualiza al instante en todas las pantallas.',
    ],
    nota: 'Si no alcanza el material, la app no deja guardar y te dice cuánto hay.',
  },
  {
    id: 'traslado-obra',
    titulo: 'Enviar o recibir material de otra obra',
    quien: 'Bodeguero y residente',
    roles: ['bodeguero', 'residente'],
    pasos: [
      <>Para enviar: <b>＋ Registrar → Traslado</b>, elige <b>A otra obra</b>, la obra que recibe, el motivo y los materiales. Sale del inventario al guardar.</>,
      <>Para recibir: en <b>Inicio</b> o en <b>Traslados → Por recibir</b>, abre el traslado. Las cantidades vienen llenas con lo enviado.</>,
      'Si llegó menos, cambia la cantidad y explica la diferencia. Toca «Confirmar lo que llegó»: entra al inventario al mismo costo.',
      'Si lo enviaste por error y todavía no lo reciben, ábrelo en Traslados y cancélalo con el motivo: el material vuelve a tu obra.',
    ],
    nota: 'Una obra con traslados en camino no se puede archivar.',
  },
  {
    id: 'conteo-fisico',
    titulo: 'Hacer un conteo físico de la bodega',
    quien: 'Bodeguero y residente; lo aplica quien tiene permiso de ajustes',
    roles: ['bodeguero', 'residente', 'gerente'],
    pasos: [
      <>Entra a <b>Conteo físico</b> (en el menú o en Inventario) y elige <b>Toda la bodega</b> o <b>Algunas categorías</b>. Toca <b>Iniciar conteo</b>.</>,
      'Cuenta cada material y anota la cantidad. La app no muestra cuánto debería haber. Puedes contar en rollos o cajas: se convierte sola.',
      'Si encuentras un material que no está en la lista, agrégalo abajo. Usa «Sin contar» para ver lo que falta.',
      <>En <b>Diferencias</b> se ve lo contado contra lo que decía la app. Quien tiene permiso de ajustes escribe el motivo y toca <b>Aplicar ajuste</b>.</>,
    ],
    nota: 'Lo que no cuentes no se toca. Mientras no se aplique, el conteo se puede cancelar y el inventario queda igual.',
  },
  {
    id: 'requisicion',
    titulo: 'Pedir material a Compras (requisición)',
    quien: 'Residente, supervisor general, bodeguero y administrador',
    roles: ['residente', 'gerente', 'bodeguero'],
    pasos: [
      <>Toca <b>＋ Registrar → Requisición a Compras</b>.</>,
      'Escribe un título y la fecha en que se necesita. Agrega los materiales con cantidad, unidad y, si aplica, un frente por línea.',
      <>Mientras sea borrador puedes editarla. Cuando esté lista, toca <b>Enviar a Compras</b>.</>,
      <>En <b>Requisiciones</b> ves si Compras la aprobó, la rechazó (con el motivo) o ya registró la compra.</>,
    ],
    nota: 'Cuando llegue el material, bodega lo recibe con una entrada ligada a la requisición.',
  },
  {
    id: 'frentes',
    titulo: 'Niveles y frentes',
    quien: 'Todo el equipo consulta. El administrador, el supervisor general y el residente administran.',
    roles: ['compras', 'gerente', 'bodeguero', 'residente', 'tecnico', 'lectura'],
    pasos: [
      <>En el menú del proyecto, abre <b>Niveles y frentes</b>. Para crear uno, toca <b>Agregar frente</b>, escribe su nombre y elige el tipo y el orden.</>,
      'Al pedir material puedes asignar un frente a cada línea. Al registrar una salida o devolución, elige el frente al que va el material o del que regresa.',
      'Consulta cuánto se pidió, cuánto salió y cuánto queda pendiente por material. Si un frente ya no se usa, desactívalo para conservar su historial.',
    ],
    nota: <>La regla de <b>Material completo</b> es provisional. El frente está activo, tiene al menos una línea comprada y ninguna aprobada o comprada pendiente de recibir. En Inicio puedes ver los frentes completados en los últimos 14 días si eres residente, supervisor general, bodeguero o de Compras.</>,
  },
  {
    id: 'expediente',
    titulo: 'Subir y descargar una planilla',
    quien: 'Residente, supervisor general, Compras y administrador pueden subir documentos.',
    roles: ['residente', 'gerente', 'compras', 'bodeguero', 'tecnico', 'lectura'],
    pasos: [
      <>Entra a <b>Expediente</b> en el menú del proyecto. En el celular está en <b>Más</b>.</>,
      <>Toca <b>Subir documento</b>, elige el archivo y deja seleccionado <b>Planilla</b>. Revisa el nombre. Puedes agregar el período, nivel o frente y notas.</>,
      <>Toca <b>Guardar documento</b>. Para buscarlo, filtra por tipo o escribe parte del nombre. Toca <b>Descargar</b> para obtener el original.</>,
    ],
    nota: 'El archivo puede ser PDF, Excel, CSV, DOCX, JPG, PNG o WEBP de hasta 10 MB. En un proyecto archivado puedes consultar y descargar.',
  },
  {
    id: 'imprevistos',
    titulo: 'Registrar un imprevisto y leer la proyección al cierre',
    quien: 'Quien tenga «ver costos» puede consultar la proyección.',
    roles: ['residente', 'gerente', 'compras', 'bodeguero', 'tecnico', 'lectura'],
    pasos: [
      <>Un imprevisto es un gasto que esperas hacer. Si eres residente o supervisor general con acceso a costos, abre <b>Presupuesto → Imprevistos</b> y registra su monto estimado. También puede hacerlo el administrador.</>,
      'Cuando el gasto ya figure en las compras, el supervisor general con costos o el administrador lo marca resuelto. Si se canceló, lo descarta. En ambos casos escribe una nota de cierre.',
      <>En <b>Proyección al cierre</b> ves lo ejecutado, lo comprometido, lo que falta comprar y los imprevistos abiertos. El saldo frente al presupuesto indica ahorro o sobrecosto. Si faltan precios, la proyección queda incompleta.</>,
    ],
  },
  {
    id: 'aprobar',
    titulo: 'Aprobar requisiciones y registrar la compra',
    quien: 'Compras',
    roles: ['compras'],
    pasos: [
      <>Abre <b>Requisiciones</b>: el número junto a la sección indica las que esperan tu decisión.</>,
      'Revisa lo que se pide y apruébala, o recházala con un motivo.',
      <>Si solo hace falta una parte, toca <b>Aprobar con cambios</b>: baja cantidades o quita materiales y escribe el motivo. Quien pidió ve lo que se pidió y lo que aprobaste.</>,
      <>Cuando hagas el pedido, toca <b>Registrar orden de compra</b> y confirma el número de OC, el proveedor, las cantidades y los precios.</>,
    ],
  },
  {
    id: 'cotizar',
    titulo: 'Cotizar y comparar una requisición',
    quien: 'Compras',
    roles: ['compras'],
    pasos: [
      <>Abre una requisición aprobada y toca <b>Agregar cotización</b> en la sección <b>Cotizaciones</b>.</>,
      'Elige el proveedor y escribe la referencia, las fechas, el crédito, la entrega y el transporte. Si debes recoger el material, puedes poner el costo estimado del viaje.',
      'Escribe el precio en la unidad de cada línea. Marca «No lo cotizó» en las líneas que el proveedor dejó fuera. Guarda y agrega las demás ofertas.',
      'Compara los precios por línea y los totales. Revisa qué cubre cada oferta, la validez y las condiciones. Si tienes el permiso «exportar», puedes descargar el comparativo en Excel.',
      <>Toca <b>Elegir</b> en la oferta que te convenga y explica el motivo si no es la más barata entre las completas.</>,
      <>Toca <b>Registrar orden de compra</b>. Confirma el proveedor y ajusta las cantidades o los precios que vienen de la cotización elegida.</>,
    ],
  },
  {
    id: 'urgente',
    titulo: 'Registrar una compra urgente en ferretería',
    quien: 'Quien tenga el permiso «compras urgentes»',
    roles: ['bodeguero', 'residente', 'gerente', 'compras', 'tecnico'],
    pasos: [
      <>Toca <b>＋ Registrar → Compra urgente</b>.</>,
      'Escribe qué compraste, cantidades, costo de cada cosa, para qué y toma la foto del recibo.',
      <>Queda <b>pendiente</b>: todavía no suma al inventario.</>,
      'Bodega la confirma al recibir el material, o el supervisor general la aprueba. Entonces suma al inventario.',
    ],
    nota: 'Quien hizo la compra no puede confirmarla ni aprobarla: siempre la revisa otra persona.',
  },
  {
    id: 'revisar',
    titulo: 'Revisar entradas con diferencias',
    quien: 'Gerente, Compras o administrador',
    roles: ['gerente', 'compras'],
    pasos: [
      <>En <b>Movimientos</b>, el número junto a la sección indica las entradas por revisar.</>,
      <>Abre la entrada, consulta <b>Diferencias con la orden de compra</b>, escribe un comentario y toca <b>Marcar revisada</b>.</>,
    ],
  },
  {
    id: 'corregir',
    titulo: 'Corregir un error o un conteo',
    quien: 'Quien tenga el permiso «ajustes»',
    roles: ['gerente', 'bodeguero', 'residente'],
    pasos: [
      <>Si un movimiento se registró mal: ábrelo en <b>Movimientos</b> y toca <b>Revertir…</b> con un motivo. Se crea el movimiento contrario y los dos quedan en la historia.</>,
      <>Si el conteo físico no coincide: <b>＋ Registrar → Ajuste de inventario</b>, con el motivo (conteo, merma o faltante).</>,
    ],
    nota: 'Nada se borra: así siempre se sabe qué pasó.',
  },
  {
    id: 'cerrar-proyecto',
    titulo: 'Cerrar (archivar) un proyecto al terminar la obra',
    quien: 'Archiva el supervisor general o el admin; bodega deja la bodega en cero',
    roles: ['gerente', 'bodeguero', 'residente'],
    pasos: [
      <>Abre <b>Cerrar proyecto</b> (en la computadora, abajo en el menú; en el celular, en <b>Más</b>). Verás la lista de verificación.</>,
      <>Si hay existencia, bodega toca <b>Trasladar todo el sobrante</b> (va a la bodega de la empresa). Lo que falta o se dañó se registra antes como ajuste.</>,
      <>Si hay herramientas, se reciben las prestadas y se tocan <b>Mover todas a la bodega de la empresa</b>.</>,
      <>Cuando todo esté en «Listo», el supervisor general escribe una nota y toca <b>Archivar proyecto</b>.</>,
    ],
    nota: 'Archivado = solo consulta: no admite movimientos, pero su consumo y costos siguen en Reportes. Solo el administrador lo reabre, con un motivo que queda en la bitácora.',
  },
  {
    id: 'pedir-herramienta',
    titulo: 'Pedir una herramienta',
    quien: 'Técnico, supervisor general o Compras',
    roles: ['tecnico', 'gerente', 'compras'],
    pasos: [
      <>Abre <b>Herramientas</b> (en el celular, en <b>Más</b>) y toca la que necesitas. Debe estar «Disponible».</>,
      <>Toca <b>Pedir esta herramienta</b>, escribe para qué y, si quieres, hasta qué día la ocupas.</>,
      <>En <b>Mis solicitudes</b> ves si está pendiente, si ya te la entregaron o por qué la rechazaron. Mientras siga pendiente, la puedes cancelar.</>,
    ],
    nota: 'Cuando bodega te la entrega, queda a tu nombre hasta que la devuelvas.',
  },
  {
    id: 'herramientas',
    titulo: 'Entregar, asignar y recibir herramientas',
    quien: 'Entregan y reciben bodeguero y residente; dan de alta y trasladan también el gerente',
    roles: ['gerente', 'bodeguero', 'residente'],
    pasos: [
      <>Abre <b>Herramientas</b>. Arriba están las <b>Solicitudes por atender</b>: toca <b>Entregar</b> (queda prestada a nombre de quien la pidió) o <b>Rechazar…</b> con el motivo.</>,
      <>Si alguien la pide en persona, abre la herramienta y toca <b>Asignar a una persona</b>: elige a quién (o escribe el nombre si no tiene usuario) y, si quieres, hasta qué día.</>,
      <>Cuando vuelva, toca <b>Recibir devolución</b> e indica si viene bien, dañada o no volvió. Si no viene bien, describe qué pasó.</>,
      <>Para mandarla a reparar, darla de baja o moverla a otro proyecto o a la bodega de la empresa: <b>Cambiar estado o trasladar</b>, con el motivo.</>,
    ],
    nota: 'El número junto a «Herramientas» en el menú suma las solicitudes por atender y los préstamos vencidos. Todo queda en el historial de la herramienta; nada se borra.',
  },
  {
    id: 'carga-inicial',
    titulo: 'Cargar desde Excel lo que ya hay en bodega',
    quien: 'Admin, supervisor general, bodeguero o residente del proyecto',
    roles: ['gerente', 'bodeguero', 'residente'],
    pasos: [
      <>Entra al proyecto y toca <b>＋ Registrar → Carga inicial desde Excel</b>.</>,
      <>Toca <b>Descargar plantilla</b>: trae todos los materiales del catálogo. Escribe la cantidad de los que hay hoy; deja vacíos los demás.</>,
      'Si un material no está en la lista, agrégalo en una fila nueva con código, descripción, categoría y unidad base. Se crea en el catálogo al guardar.',
      <>Sube el archivo. Revisa la vista previa: las filas con error dicen qué corregir. Corrige el Excel y vuelve a subirlo.</>,
      <>Cuando no haya errores, toca <b>Cargar … materiales al inventario</b>.</>,
    ],
    nota: 'Todo se guarda en un solo movimiento de carga inicial. Lo que subas se suma a lo que ya hay: no subas el mismo archivo dos veces. Si algo salió mal, se revierte como cualquier movimiento.',
  },
  {
    id: 'mi-cuenta',
    titulo: 'Cambiar mi contraseña o activar la verificación en dos pasos',
    quien: 'Todos',
    roles: [],
    pasos: [
      <>Abre <b>Mi cuenta</b>: en la computadora, toca tu nombre arriba o en el menú; en el celular, <b>Cuenta</b> arriba o <b>Más → Mi cuenta</b>.</>,
      <>Para cambiar la contraseña escribe la actual y dos veces la nueva (al menos 8 caracteres).</>,
      <>Para la verificación en dos pasos instala en tu celular una app autenticadora (por ejemplo Google Authenticator o Microsoft Authenticator), toca <b>Activar verificación en dos pasos</b>, escanea el código y escribe los 6 dígitos que muestra la app.</>,
    ],
    nota: 'Con la verificación activa, al entrar se pide también el código de la app. Para el administrador es obligatoria: la app se la pide antes de dejarlo entrar y no se puede desactivar. Si perdiste el celular, toca «Cerrar sesión en todos los dispositivos» y avisa al administrador.',
  },
  {
    id: 'catalogo',
    titulo: 'Agregar un material, proveedor o presentación al catálogo',
    quien: 'Agregan admin, Compras, supervisor general, bodeguero y residente; editan Compras y el admin',
    roles: ['compras', 'gerente', 'bodeguero', 'residente'],
    pasos: [
      <>Abre <b>Catálogo</b> (en la computadora, arriba o en el menú del proyecto; en el celular, en <b>Más</b>).</>,
      <>Antes de crear, búscalo: si ya existe con otro nombre, úsalo para no repetirlo.</>,
      <>Toca <b>＋ Nuevo material</b>: código, descripción, categoría, unidad base (en la que se cuenta) y, si se compra en rollos o cajas, su presentación. Ej.: 1 rollo = 100 m.</>,
      <>Los proveedores se agregan en la pestaña <b>Proveedores</b> o desde la misma entrada, con «＋ Agregar proveedor nuevo».</>,
    ],
    nota: 'El catálogo es el mismo para todos los proyectos. Un material con existencia o pedidos abiertos no se puede desactivar, y su unidad base no cambia después del primer movimiento.',
  },
  {
    id: 'presupuesto',
    titulo: 'Cargar el presupuesto por partidas y frentes',
    quien: 'El supervisor general (con «ver costos») o el administrador',
    roles: ['gerente'],
    pasos: [
      <>Abre <b>Presupuesto</b> en el menú del proyecto.</>,
      <>Agrega cada partida con <b>＋ Partida</b>: código, nombre y montos de materiales, mano de obra e indirectos. O descarga la plantilla, llénala y súbela en <b>Importar partidas desde Excel</b>.</>,
      'Si el presupuesto no viene dividido, crea una sola partida «General» con el monto de materiales.',
      <>En <b>Por nivel o frente</b>, selecciona el monto de <b>Asignado</b> para editar el presupuesto de materiales de ese frente.</>,
      <>Al pedir material, la requisición lleva su partida. Compras ve cuánto le queda a la partida y un aviso si la compra la pasa.</>,
    ],
    nota: 'El monto de materiales es el máximo de compras de la partida. En el corte por frente, Asignado es el presupuesto de materiales. Ejecutado es el valor de lo recibido neto de reversiones. Comprometido es la compra pendiente de recibir y Por comprar es lo aprobado que aún no se compra; si no hay un precio registrado, usa el precio de la cotización elegida. Si aún no hay precio, se estima con el costo promedio del material. Para calcular el Saldo proyectado, resta esos tres montos al asignado. Consumido muestra el valor de las salidas netas de devoluciones y reversiones.',
  },
  {
    id: 'reportes',
    titulo: 'Ver reportes y exportar a Excel',
    quien: 'Todos ven reportes; exporta quien tenga el permiso «exportar»',
    roles: [],
    pasos: [
      <>Abre <b>Reportes</b> y elige uno: existencias, movimientos por fechas, consumo o costos.</>,
      'Ajusta los filtros.',
      <>Toca <b>Exportar a Excel</b>. En el navegador se descarga; en el programa de Windows se abre «Guardar como» y después puedes tocar <b>Abrir</b>.</>,
    ],
  },
];

export type Pregunta = { pregunta: string; respuesta: ReactNode };

export const PREGUNTAS: Pregunta[] = [
  {
    pregunta: 'Olvidé mi contraseña. ¿Qué hago?',
    respuesta: <>En la pantalla de ingreso toca <b>«¿Olvidaste tu contraseña?»</b> y escribe tu correo. Te llega un enlace para crear una nueva. En el programa de Windows el enlace abre la web; después entras al programa con la contraseña nueva.</>,
  },
  {
    pregunta: 'Cambié de celular o perdí la app autenticadora y no puedo entrar.',
    respuesta: <>Avísale al administrador: él quita tu verificación en dos pasos desde el panel de Supabase y entras solo con la contraseña. Después vuelve a activarla en <b>Mi cuenta</b> con el celular nuevo.</>,
  },
  {
    pregunta: 'No veo un proyecto en el que trabajo.',
    respuesta: 'Solo ves los proyectos a los que te asignaron. Pídele al administrador que te agregue al equipo de ese proyecto.',
  },
  {
    pregunta: '¿Por qué no veo montos ni costos?',
    respuesta: <>Los montos solo aparecen con el permiso <b>«Ver costos»</b> (lo marca la llave 🔑). Lo asigna el administrador según tu rol.</>,
  },
  {
    pregunta: 'No me aparece el botón para registrar algo.',
    respuesta: <>En <b>＋ Registrar</b> solo aparece lo que tu rol y tus permisos permiten en ese proyecto. Si el proyecto está archivado, solo se puede consultar.</>,
  },
  {
    pregunta: '¿Puedo registrar sin internet?',
    respuesta: 'No. Sin señal aparece la franja roja «Sin conexión» y no se puede guardar nada, para que nunca haya datos a medias. Anota lo necesario y regístralo cuando vuelva la señal.',
  },
  {
    pregunta: 'Me equivoqué al registrar. ¿Lo puedo borrar?',
    respuesta: <>No se borra, se corrige: quien tenga el permiso de ajustes abre el movimiento y toca <b>Revertir…</b> con un motivo. Si no tienes el permiso, avísale al bodeguero o al supervisor general.</>,
  },
  {
    pregunta: 'No encuentro un material al registrar.',
    respuesta: <>Búscalo por código o por una parte del nombre. Si no está, agrégalo en <b>Catálogo → ＋ Nuevo material</b> (o pídeselo a Compras). Si estaba desactivado, Compras o el administrador lo pueden activar de nuevo.</>,
  },
  {
    pregunta: '¿Por qué mi entrada dice «Por revisar»?',
    respuesta: 'Porque Bodega detectó una diferencia con la orden de compra, como un faltante, un sobrante o material dañado. La entrada ya sumó al inventario. El supervisor general o Compras revisa las diferencias y deja un comentario.',
  },
  {
    pregunta: '¿Por qué no puedo confirmar mi propia compra urgente?',
    respuesta: 'Es un control: otra persona (bodega o el supervisor general) confirma que el material llegó. Así nadie aprueba su propio gasto.',
  },
  {
    pregunta: '¿Quién ve lo que registro?',
    respuesta: 'Las personas asignadas al proyecto. Cada registro guarda quién lo hizo y cuándo, y las fotos de facturas y recibos solo las ve el equipo del proyecto.',
  },
  {
    pregunta: '¿Cómo pongo la app en mi celular?',
    respuesta: <>En Android (Chrome), entra a la web y toca <b>Instalar</b> en la tarjeta de «Mis proyectos». En iPhone (Safari), toca <b>Compartir</b> y luego <b>«Agregar a pantalla de inicio»</b>. Queda como un ícono más.</>,
  },
  {
    pregunta: 'Windows dice «Windows protegió tu PC» al instalar el programa.',
    respuesta: <>Aparece porque el programa todavía no tiene firma digital. Si te lo dio el administrador, toca <b>Más información → Ejecutar de todas formas</b>. Si no sabes de dónde salió el archivo, no lo instales y pregunta.</>,
  },
  {
    pregunta: 'Uso una computadora o un celular compartido.',
    respuesta: <>Toca <b>Salir</b> al terminar. Así la siguiente persona no entra con tu usuario.</>,
  },
  {
    pregunta: '¿Dónde veo la respuesta a mi pregunta o sugerencia?',
    respuesta: <>En <b>Ayuda → Mis mensajes</b>. Ahí aparece cada mensaje que enviaste y la respuesta del administrador.</>,
  },
];
