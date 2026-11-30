# Plan maestro del Desarrollador B

B implementa permisos por acción, escritura de componentes y órdenes, aprobación comercial, calidad, materiales, entrega y posventa. Asignar una ficha completa por ID. El repositorio contiene el [contrato HTTP](api-v1.md), las [reglas y los datos de prueba](modelo-y-contratos.md) y el [orden de implementación](plan-implementacion.md).

## Sprint 1 Permisos catálogo y orden

FGAP120 asigna **55 horas** a B. Las fichas conservan las tareas 1.1, 2.1–2.6, 4.1, 4.2, 4.4 y 4.5.

### B1-01 Permisos por operación

**HU13 · 1.1 · 3 h.** La matriz revisada lista acciones de las 15 historias con asignación de perfiles pendiente. Usar los códigos de permiso del [contrato HTTP](api-v1.md) y la [regla de ámbito](modelo-y-contratos.md#identidad-y-permisos). `src/modules/identidad/administration-view.tsx` ilustra los ámbitos actuales.

1. Mapear perfil → permiso → ámbito del recurso para las capacidades que se vayan a integrar. Empezar por cuenta cliente propia y cuentas internas para lectura de ficha, plano, alta de catálogo y emisión de órdenes.
2. Resolver las diferencias de la matriz cuando lleguen sus fichas. Confirmar rol de operario y supervisor para avance, responsable de liberación de calidad, funciones de revisión y publicación, y acceso interno a posventa. El cliente recibe la capacidad de reporte de HU10 bajo su propia empresa.
3. Entregar a A el mapa ratificado y ejemplos con permiso concedido y denegado. Para pruebas, preparar concesiones sintéticas explícitas. Los handlers nuevos consultan los permisos de servidor de `A1-02`.

**Contrato que consume.** `GET /api/v1/sesion` lo implementa A. El mapa interno del servidor entrega los permisos efectivos que esa ruta puede proyectar. [Identidad y archivos](api-v1.md#identidad-y-archivos).

**Aceptar cuando.** A puede validar por separado lectura de ficha, apertura de plano y edición. Un cliente de A carece de permisos internos y el permiso de su portal queda limitado a su empresa. La capacidad de decidir una cotización es independiente de publicarla.

### B1-02 Alta y edición de componentes

**HU01 · 2.1, 2.2, 2.4, 2.5 y 2.6 · 25 h.** Usar actor y permisos de `A1-02` y `B1-01`. Trabajar en `src/modules/catalogo/part-form.tsx`, `/catalogo/nuevo` y `/catalogo/[parte]/editar`. [Catálogo y archivos](modelo-y-contratos.md#catálogo-y-archivos).

1. Modelar número de parte, descripción, material, dimensiones con unidad y procesos. Normalizar el número de parte y aplicar unicidad en el ámbito confirmado. Preparar las referencias de material y proceso que consume el formulario.
2. Implementar alta y edición con validación en servidor. Comprobar versión antes de modificar. Guardar actor y fecha de alta y actualización. El número de parte permanece como identificador visible de la ficha.
3. Adaptar `PartForm` para enviar y mostrar errores por campo. Tras guardar, abrir la ficha que lee A. Entregar a `A1-03` la consulta de registro autorizado y los datos de catálogo de prueba. La prueba de archivos de 2.6 se completa con `B1-03`.

**Endpoints.** `POST /api/v1/catalogo/componentes` y `PATCH /api/v1/catalogo/componentes/{componenteId}`. [Catálogo](api-v1.md#catálogo).

**Aceptar cuando.** El alta válida retorna la ficha que A consulta. Un número de parte duplicado dentro del ámbito devuelve `409 PARTE_DUPLICADA`. Faltantes devuelven `422`, una versión anterior devuelve `409` y el perfil de consulta recibe `403` al editar.

### B1-03 Plano vigente privado

**HU01 · 2.3 · 6 h.** Depende de `B1-02` y del servicio de `A1-02`. Conectar el bloque de plano en `src/modules/catalogo/part-form.tsx` y el resultado a la ficha de A. [Catálogo y archivos](modelo-y-contratos.md#catálogo-y-archivos).

1. Aceptar un PDF o imagen admitida, o una referencia a un archivo existente autorizado. Validar revisión, tamaño, contenido y versión del componente. Guardar el vínculo y confirmar el puntero vigente solo al concluir.
2. Conservar el autor y el cambio de revisión. En el formulario mostrar revisión actual, carga en curso y error de archivo. Usar el ID devuelto para que A exponga la descarga privada a quien corresponda.

**Endpoint.** `PUT /api/v1/catalogo/componentes/{componenteId}/plano-vigente`. A aporta la descarga `GET /api/v1/archivos/{archivoId}`. [Catálogo](api-v1.md#catálogo).

**Aceptar cuando.** Un archivo válido queda en revisión `R1`. El reemplazo `R2` deja una sola revisión vigente. Si la carga falla o la versión es obsoleta, sigue visible `R1`. La ficha puede abrirse sin permiso para el PDF.

### B1-04 Modelo de pedido aceptado y orden

**HU04 · 4.1 · 5 h.** Implementar en `src/modules/produccion` después de los contratos de cuenta y catálogo. B conserva la escritura de ambos registros. [Cotización y pedido](modelo-y-contratos.md#cotización-y-pedido), [orden y producción](modelo-y-contratos.md#orden-y-producción).

1. Relacionar pedido aceptado, empresa, ítem de componente y orden. Guardar referencia de aceptación, cantidad y fecha requerida. Preparar pedidos sintéticos persistentes de dos empresas para S1.
2. Crear la consulta de pedidos aptos para emitir orden. Aplicar permiso, ámbito y búsqueda por referencia. Excluir ítems sin saldo para crear. Entregar a `B1-05` y `A1-04` las consultas del ítem y el resumen de orden. En S2, `B2-03` añade el alta real del pedido.

**Endpoint.** `GET /api/v1/pedidos-aceptados`. [Órdenes iniciales](api-v1.md#órdenes-iniciales).

**Aceptar cuando.** Planeamiento encuentra el pedido aceptado propio de su ámbito y puede reconocer su componente y saldo. Una referencia sin aceptación o fuera del ámbito queda fuera de la selección.

### B1-05 Alta edición y detalle de orden

**HU04 · 4.2, 4.4 y 4.5 · 16 h.** Usa `B1-04`. Trabajar en `src/modules/produccion/order-views.tsx` y `/produccion/nueva-orden`, `/produccion/[orden]` y `/produccion/[orden]/editar`.

1. Crear la orden desde el ítem de un pedido aceptado. Obtener empresa y componente de ese vínculo y cotejar la entrada. Verificar saldo y versión de la fuente al escribir. Asignar número único, estado `pendiente` y saldo igual a cantidad.
2. En estado inicial permitir edición de cantidad, fecha requerida y prioridad. Validar el saldo disponible para esa orden y conservar el vínculo al pedido. Después de programar, dirigir los cambios de ejecución a la ficha dueña. Guardar el autor y fecha de los cambios.
3. Alimentar formulario y detalle con lecturas reales y entregar a `A1-04` la orden persistida para su recorrido de aceptación.

**Endpoints.** `POST /api/v1/ordenes`, `GET /api/v1/ordenes/{ordenId}` y `PATCH /api/v1/ordenes/{ordenId}`. [Órdenes iniciales](api-v1.md#órdenes-iniciales).

**Aceptar cuando.** Crear desde un pedido aceptado de 50 piezas devuelve `201`, una orden pendiente y saldo 50. Repetir la misma clave conserva el ID. Se rechazan un componente distinto, un pedido no aceptado y una cantidad que exceda el saldo disponible. El detalle que abre A muestra esos mismos datos.

## Sprint 2 Decisión comercial y pedido

### B2-01 Revisión y decisión humana

**HU11.** Depende de `A2-02` y `A2-03`. Trabajar en `src/modules/comercial/approval-view.tsx` y `/comercial/aprobaciones`. [Cotización y pedido](modelo-y-contratos.md#cotización-y-pedido).

1. Cargar la bandeja por versiones en revisión mediante `GET /api/v1/cotizaciones?estado=pendiente_revision` de A. La selección carga la versión exacta con desglose, insumos, supuestos, alertas y fecha.
2. Guardar aprobar, observar o rechazar con autor y fecha. Exigir motivo al observar o rechazar. Para aprobar, comprobar fecha confirmada igual a la versión, importe y ausencia de bloqueos. Escribir con condición de versión vigente y estado pendiente.
3. Mostrar confirmación o motivo de rechazo. Al modificar fecha o precio, devolver al circuito de versión de A.

**Endpoint.** `POST /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}/decisiones`. [Decisión publicación y pedido](api-v1.md#decisión-publicación-y-pedido).

**Aceptar cuando.** Una versión apta cambia a `aprobada`. Advertencia crítica o fecha distinta devuelve `409` y mantiene el estado original. Un usuario solo de consulta recibe `403`. Dos decisiones concurrentes dejan una sola decisión efectiva.

### B2-02 Vista previa y publicación

**HU11 y HU15.** Depende de `B2-01`. Trabajar en `src/modules/comercial/approval-view.tsx` y el caso de uso de publicación. Entregar la lectura de publicación vigente a `A4-02`.

1. Construir la proyección pública de la versión con código, número de versión, importe, moneda y fecha aprobada. Mostrar elegibilidad y campos publicables en la vista previa.
2. Exigir el permiso independiente de publicación y la referencia aprobada vigente. Guardar actor, fecha y versión en una transacción. Actualizar el puntero de publicación y conservar la anterior en historial.
3. Compartir la proyección ya acotada por empresa y su lectura con A. La publicación vigente anterior se conserva durante la edición o revisión de una nueva versión.

**Endpoints.** `GET /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}/vista-publicacion` y `POST /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}/publicaciones`. [Decisión publicación y pedido](api-v1.md#decisión-publicación-y-pedido).

**Aceptar cuando.** Publicar la versión 1 aprobada la deja visible para su empresa. Intentar publicar la versión 2 en borrador devuelve `409`. Al aprobar y publicar la versión 2 se reemplaza la versión visible y el historial conserva ambas.

### B2-03 Registro de aceptación comercial

**Continuidad de HU04.** Usa pedidos de `B1-04` y versiones de `B2-01`. Agregar la captura al selector autorizado de `/produccion/nueva-orden` desde `src/modules/produccion/order-views.tsx`, reutilizando la UI del módulo.

1. Registrar aceptación ya verificada con empresa, fecha, referencia comercial e ítems. Permitir la referencia EMITE manual. Si se indica una versión de SYCLOX, verificar aprobación, empresa, componente y cantidad.
2. Evitar referencias de aceptación duplicadas en la misma empresa. Devolver el pedido apto para que el formulario de orden lo recargue y seleccione. Entregar a A la consulta de pedido y su fecha aprobada si existe.

**Endpoint.** `POST /api/v1/pedidos-aceptados`. [Decisión publicación y pedido](api-v1.md#decisión-publicación-y-pedido).

**Aceptar cuando.** El pedido registrado aparece en `GET /api/v1/pedidos-aceptados` y permite crear la orden. Publicar una cotización no crea pedido. Una versión de otra empresa o una referencia de aceptación duplicada no se puede registrar.

## Sprint 3 Calidad materiales y entrega

### B3-01 Inspección certificado y regularización

**HU07.** Usa orden de `B1-05` y archivos de `A1-02`. Trabajar en `src/modules/calidad/quality-views.tsx`, `/calidad`, `/calidad/inspecciones/nueva` y `/calidad/[orden]`. [Calidad materiales y trazabilidad](modelo-y-contratos.md#calidad-materiales-y-trazabilidad).

1. Registrar inspección por orden o componente con fecha, resultado y observación. Derivar el responsable de la sesión. Mostrar en lista y detalle el resultado efectivo y el certificado pendiente o disponible.
2. Asociar archivo privado o referencia autorizada como certificado. Actualizar con versión y conservar el vínculo al registro. La descarga sigue el permiso de certificado de Calidad.
3. Regularizar la inspección específica con permiso, resultado, motivo y evidencia cuando aplique. Conservar la original y exponer a `B3-02` la condición de liberación de esa orden.

**Endpoints.** `GET /api/v1/calidad/inspecciones`, `POST /api/v1/calidad/inspecciones`, `GET /api/v1/calidad/inspecciones/{inspeccionId}`, `PUT /api/v1/calidad/inspecciones/{inspeccionId}/certificado` y `POST /api/v1/calidad/inspecciones/{inspeccionId}/regularizaciones`. [Calidad trazabilidad y entrega](api-v1.md#calidad-trazabilidad-y-entrega).

**Aceptar cuando.** Una inspección queda en la orden con autor, fecha y certificado pendiente. Agregar un certificado permitido lo hace disponible. Una no conformidad sigue abierta hasta su regularización aplicable y queda visible en historial.

### B3-02 Trazabilidad y entrega

**HU07 y vínculo para posventa.** Usa `A3-02`, `B3-01` y `B3-03`. Trabajar en el detalle de `/calidad/[orden]`, el historial de `/catalogo/[parte]` junto con A y el caso de entrega de producción.

1. Componer cronología autorizada por orden o componente con tipos, fecha, referencia y estado de cada evento. Consultar información real de los módulos. Incluir el evento de entrega y, al integrar `B4-01`, la referencia de campo autorizada.
2. Registrar la entrega desde la orden con fecha y referencia de pieza, lote o ítem. Validar en la misma transacción el saldo final, la condición de Calidad y el estado. Guardar el vínculo al pedido y cambiar la orden a `entregada`.
3. Entregar a `A4-02` y `B4-02` ID de entrega, pedido, empresa, componente y referencia visible. La navegación conserva el ID creado.

**Endpoints.** `GET /api/v1/trazabilidad` y `POST /api/v1/ordenes/{ordenId}/entregas`. [Calidad trazabilidad y entrega](api-v1.md#calidad-trazabilidad-y-entrega).

**Aceptar cuando.** Una orden completada con no conformidad abierta devuelve `409 CALIDAD_BLOQUEA_ENTREGA`. Tras regularización conforme y con saldo cerrado, se registra una entrega. La cronología muestra la inspección original, la regularización y la entrega en orden.

### B3-03 Consumos y correcciones

**HU08.** Usa orden de `B1-05` y referencias de material de `B1-02`. Trabajar en `src/modules/materiales/material-views.tsx`, `/materiales` y `/materiales/[orden]`. [Calidad materiales y trazabilidad](modelo-y-contratos.md#calidad-materiales-y-trazabilidad).

1. Capturar material, unidad, cantidad positiva y fecha para una orden vigente. Guardar autor, consumo previsto si existe y movimiento idempotente.
2. Listar movimientos y totales por material y unidad. Vincular al detalle de orden y entregar los eventos de consumo a `B3-02`.
3. Corregir con permiso, motivo, valor efectivo y versión esperada. Conservar el movimiento original y recalcular el total al guardar.

**Endpoints.** `GET /api/v1/ordenes/{ordenId}/consumos`, `POST /api/v1/ordenes/{ordenId}/consumos` y `POST /api/v1/consumos/{consumoId}/ajustes`. [Materiales](api-v1.md#materiales).

**Aceptar cuando.** `3.500 kg` y `2 m` se muestran en totales independientes. Un reintento conserva un movimiento. Tras corregir `3.500` a `3.000` se conserva el original y solo cambia el total efectivo de kg.

## Sprint 4 Posventa reportes y evaluación

### B4-01 Seguimiento interno

**HU09.** Usa archivos de `A1-02` y referencias de entrega de `B3-02`. Trabajar en `src/modules/posventa/post-sale-views.tsx`, `/posventa`, `/posventa/nuevo` y `/posventa/[reporte]`. [Portal y posventa](modelo-y-contratos.md#portal-y-posventa).

1. Registrar fecha, fuente, observación, horas opcionales y evidencia con vínculo de entrega o referencias disponibles. Desde una entrega, obtener empresa, pedido y componente del servidor. Sin entrega identificada, conservar datos parciales y mostrar vínculo pendiente.
2. Mostrar una cronología filtrada por fuente, estado, empresa o componente. Separar el texto original, vínculo y anexos de las evaluaciones de `B4-03`.
3. Permitir resolver el vínculo mediante entrega autorizada con motivo y versión. Guardar el cambio y verificar coincidencia de empresa, pedido y componente con la información conocida.

**Endpoints.** `GET /api/v1/posventa/reportes`, `POST /api/v1/posventa/reportes`, `GET /api/v1/posventa/reportes/{reporteId}` y `PATCH /api/v1/posventa/reportes/{reporteId}/vinculo`. [Reportes y evaluación](api-v1.md#reportes-y-evaluación).

**Aceptar cuando.** El reporte sin horas conserva `null` y puede quedar pendiente de vínculo. Vincular una entrega incompatible devuelve `409`. Vincular la correcta conserva la fuente y registra el ajuste.

### B4-02 Encuestas e incidencias cliente

**HU10.** Usa `A1-02` y el pedido y entrega de `A4-02` y `B3-02`. Trabajar en `src/modules/portal/report-views.tsx` y `/portal/reportes`, `/portal/reportes/nuevo` y `/portal/reportes/[reporte]`.

1. Permitir que el cliente elija un componente entregado a su empresa y tipo de reporte. Encuesta exige valoración de 1 a 5 y admite observación. Incidencia exige descripción y admite foto y horas de uso.
2. Crear en el mismo registro de posventa con canal portal, fuente cliente y estado `pendiente_revision`. Obtener la empresa desde sesión y validar la entrega. Usar la misma clave si se reenvía el formulario tras una interrupción.
3. Conectar lista y detalle del portal a la proyección del reporte. Mostrar referencia, datos enviados y estado público. Abrir los adjuntos autorizados mediante el servicio compartido.

**Endpoints.** `GET /api/v1/portal/reportes`, `POST /api/v1/portal/reportes` y `GET /api/v1/portal/reportes/{reporteId}`. [Reportes y evaluación](api-v1.md#reportes-y-evaluación).

**Aceptar cuando.** Una incidencia propia genera el mismo ID en portal y posventa. Una encuesta incompleta devuelve `422`. Un pedido de otra empresa responde `404`. El reporte en vista cliente muestra el estado y los datos de origen autorizados.

### B4-03 Evaluación técnica y recomendaciones

**HU12.** Usa reporte de `B4-01` o `B4-02`. Trabajar en `src/modules/posventa/post-sale-views.tsx` y `/posventa/[reporte]`. [Portal y posventa](modelo-y-contratos.md#portal-y-posventa).

1. Presentar datos de uso, evidencia y origen antes de registrar una decisión. Permitir ver el historial de evaluaciones con el permiso técnico.
2. Guardar resultado, conclusión, fecha y especialista. Distinguir validado, observado, rechazado y solicitud de aclaración. Conservar la versión que se evaluó.
3. Vincular la recomendación a la evaluación y al componente cuando esté identificado. Proyectar el estado público para `B4-02` y mantener la conclusión en la vista técnica.

**Endpoints.** `GET /api/v1/posventa/reportes/{reporteId}/evaluaciones` y `POST /api/v1/posventa/reportes/{reporteId}/evaluaciones`. [Reportes y evaluación](api-v1.md#reportes-y-evaluación).

**Aceptar cuando.** Solicitar aclaración conserva el reporte pendiente y agrega historial. Una evaluación validada con conclusión y recomendación queda asociada al componente. El reporte original sigue legible, y aprobar bajo una versión anterior devuelve `409`.

## Sprint 5 Integración y entrega

### B5-01 Orden entrega y trazabilidad de campo

Comprobar con datos persistentes el recorrido pedido aceptado → orden → programación y avance de A → consumo → no conformidad → regularización → entrega → reporte → evaluación. Repetir fallos de permiso, conflicto de saldo, certificado privado, reintento de una entrega y cruce de empresa al crear reporte. Verificar la cronología y el vínculo a pieza, lote o ítem. Entregar el conjunto de datos reproducible y resultados del [contrato](api-v1.md#sprint-5). A prueba acceso, publicación, PWA y portal en `A5-01`.

**Aceptar cuando.** La orden se entrega una vez después de liberar Calidad, y el reporte y la evaluación aparecen en la cronología del mismo componente. El expediente conserva los eventos originales y las correcciones.
