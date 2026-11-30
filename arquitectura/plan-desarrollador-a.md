# Plan maestro del Desarrollador A

A implementa identidad, consultas de catálogo y órdenes, cálculo comercial, programación, avances, solicitudes y seguimiento del portal. Asignar una ficha completa por ID. El repositorio contiene las pantallas, el [contrato HTTP](api-v1.md) y las [reglas y datos de prueba compartidos](modelo-y-contratos.md). El [plan de implementación](plan-implementacion.md) indica cómo entregar y quién integra cada cruce.

## Sprint 1 Acceso catálogo y orden

FGAP120 asigna **56 horas** a A. Las fichas conservan las tareas 1.2–1.5, 3.1–3.5, 4.3 y 4.6.

### A1-01 Cuentas y sesión

**HU13 · 1.2 y 1.3 · 12 h.** Trabajar en `src/modules/identidad/access-view.tsx`, `src/app/(acceso)/acceso/page.tsx`, la entrada `src/app/page.tsx` y la capa de sesión de `src/server`. La biblioteca y la base se ratifican antes de integrar la configuración. El contexto de actor se puede construir y probar de inmediato. [Identidad y permisos](modelo-y-contratos.md#identidad-y-permisos).

1. Modelar usuario habilitado, empresa y membresía. Adaptar las sesiones del proveedor al `Actor` compartido. Registrar cómo preparar cuentas sintéticas y las variables necesarias sin valores sensibles.
2. Conectar el formulario a la biblioteca y la opción de salir al cierre real. Mostrar error genérico de credenciales, progreso de envío y estado de sesión vencida. La sesión activa deriva a `/inicio` o `/portal` según el ámbito. La entrada sin sesión deriva a `/acceso`.
3. Entregar a B la resolución de contexto y un proveedor de prueba inyectable en las pruebas. Representar expiración, revocación y cuenta deshabilitada a través de la misma interfaz que usará la aplicación.

**Endpoints.** `GET /api/v1/sesion`. Con Better Auth, `POST /api/auth/sign-in/email` y `POST /api/auth/sign-out`. [Identidad y archivos](api-v1.md#identidad-y-archivos).

**Aceptar cuando.** Una cuenta interna y una cliente llegan a sus zonas, `GET /api/v1/sesion` devuelve sus datos y permisos, y la misma petición tras cerrar la sesión devuelve `401`. Contraseña incorrecta y cuenta deshabilitada muestran el mismo error de acceso. El menú de salida funciona en móvil y escritorio.

### A1-02 Autorización y descarga privada

**HU13 · 1.4 y 1.5 · 13 h. HU02 · 3.4 · 4 h.** Usar el actor de `A1-01` y los permisos de `B1-01`. Trabajar en `src/server`, los layouts `src/app/(interno)/layout.tsx` y `src/app/(cliente)/layout.tsx`, `src/ui/shell.tsx` y el endpoint de archivos. [Identidad y permisos](modelo-y-contratos.md#identidad-y-permisos).

1. Exigir sesión y ámbito del layout. Implementar comprobaciones reutilizables de permiso y ámbito del recurso para páginas, casos de uso y endpoints. Obtener la empresa cliente exclusivamente del actor y conservar la condición de empresa al consultar y escribir.
2. Implementar descarga privada por `archivoId`. Resolver metadatos y vínculo confirmado, verificar acceso al propietario y permiso de lectura del tipo de archivo, y devolver la descarga con cabeceras privadas. Entregar a B la interfaz para guardar, vincular y leer archivos autorizados.
3. Conectar el enlace de la ficha a esa descarga. Aplicar el mismo servicio a certificados y evidencias posteriores. Preparar prueba con dos empresas y una cuenta que pueda consultar la ficha pero carezca del permiso del archivo.

**Endpoint.** `GET /api/v1/archivos/{archivoId}`. [Identidad y archivos](api-v1.md#identidad-y-archivos).

**Aceptar cuando.** Sesión vencida obtiene `401` y la página deriva al acceso. La falta del permiso requerido devuelve `403`. Un archivo de otra empresa devuelve `404`. El actor habilitado descarga el contenido y la respuesta privada incluye `Cache-Control: private, no-store`. Un rol sin plano sigue viendo las partes permitidas de la ficha.

### A1-03 Consulta de catálogo e historial

**HU02 · 3.1–3.3 y 3.5 · 17 h.** Depende del contrato de componente de `B1-02` y de la descarga de `A1-02`. Trabajar en `src/modules/catalogo/catalog-views.tsx`, `src/app/(interno)/catalogo/page.tsx` y `src/app/(interno)/catalogo/[parte]/page.tsx`. [Catálogo y archivos](modelo-y-contratos.md#catálogo-y-archivos).

1. Extraer los datos de ejemplo de la lectura funcional. Crear casos de uso para listar por parte o descripción y filtrar por IDs de material y proceso. Aplicar paginación y orden estable. Mantener los controles y su información al cambiar de página.
2. Resolver `[parte]` mediante el número de parte autorizado y pasar a la ficha las dimensiones, unidad, material, procesos y revisión actual disponible. Reutilizar `PartView` y las pestañas de documentos e historial.
3. Consultar vínculos reales a fabricación y cotizaciones cuando existan. Filtrar cada referencia por su ámbito. Mostrar **Sin resultados**, **Sin historial** y **Plano no disponible** cuando correspondan.

**Endpoints.** `GET /api/v1/catalogo/componentes`, `GET /api/v1/catalogo/componentes/{componenteId}` y `GET /api/v1/catalogo/componentes/{componenteId}/historial`. [Catálogo](api-v1.md#catálogo).

**Aceptar cuando.** Buscar `NP-DEMO-01` y filtrar por su material conduce a la ficha de B. Cambiar a un proceso distinto devuelve un listado vacío. El componente sin antecedentes tiene ficha válida e historial vacío. El historial omite vínculos fuera del alcance.

### A1-04 Listado de órdenes y recorrido integrado

**HU04 · 4.3 y 4.6 · 10 h.** Usar el pedido y resumen de orden de `B1-04` y el alta y detalle de `B1-05`. Trabajar en `src/modules/produccion/production-views.tsx`, `order-collection.tsx` del mismo directorio y `src/app/(interno)/produccion/page.tsx`. [Orden y producción](modelo-y-contratos.md#orden-y-producción).

1. Implementar listado servidor con estado, fecha requerida, prioridad y paginación. Mostrar referencia, componente, cliente autorizado, cantidad y saldo. Conservar los filtros en la URL y conectar la fila al detalle real de B.
2. Preparar el recorrido de aceptación con cuenta habilitada, filtro de catálogo, ficha, descarga y creación de la orden de prueba por B. Leer la orden con los filtros y comprobar acceso cruzado.

**Endpoint.** `GET /api/v1/ordenes`. [Órdenes iniciales](api-v1.md#órdenes-iniciales).

**Aceptar cuando.** La orden nueva de 50 piezas aparece como `pendiente` con saldo 50. Un filtro del intervalo o prioridad que queda fuera devuelve lista vacía. Las referencias inválidas y una cuenta ajena se comprueban también desde los endpoints de B.

## Sprint 2 Cotizaciones asistidas

### A2-01 Cálculo preliminar

**HU03.** Reutilizar la ficha `A1-03` y el editor `src/modules/comercial/quote-editor.tsx` en `/comercial/cotizaciones/[cotizacion]`. El origen por solicitud puede probarse con una solicitud persistente sintética hasta `A4-01`. [Cotización y pedido](modelo-y-contratos.md#cotización-y-pedido).

1. Validar origen autorizado, moneda, cantidad, líneas de material o proceso, tiempos, precios y supuestos. Calcular los costos por unidad con aritmética decimal. Aplicar el porcentaje como recargo sobre costo con el redondeo acordado para el ejemplo.
2. Devolver desglose y advertencias con código, mensaje y bandera de bloqueo. Marcar costo faltante o vencido. Si Comercial introduce un supuesto de costo, guardar de dónde procede y su justificación.
3. Conectar los controles de cálculo al servidor y mostrar el resultado junto con los supuestos. Mantener la misma función para recalcular al guardar en `A2-02`.

**Endpoint.** `POST /api/v1/cotizaciones/calcular`. [Cálculo y versiones](api-v1.md#cálculo-y-versiones).

**Aceptar cuando.** Para costo unitario `365.50 USD`, recargo `20` y 12 unidades resultan `438.60` por unidad y `5263.20` de lote. El costo faltante queda visible como advertencia bloqueante con el importe pendiente. Un insumo negativo devuelve `422`.

### A2-02 Borradores y versiones

**HU03.** Usa el cálculo de `A2-01`. Trabajar en `src/modules/comercial/commercial-views.tsx` y `quote-editor.tsx` del mismo directorio y en las páginas `/comercial/cotizaciones`, `/comercial/cotizaciones/nueva` y `/comercial/cotizaciones/[cotizacion]`. [Cotización y pedido](modelo-y-contratos.md#cotización-y-pedido).

1. Crear cotización y versión 1 en una sola escritura como `borrador`. Derivar empresa del origen cuando sea una solicitud y verificar el alcance de la empresa cuando sea un componente. Conservar referencia EMITE opcional, versión, entradas, resultados y fecha propuesta.
2. Guardar cambios en otra versión a partir de `versionBaseId`. Comparar con la versión actual y asignar el siguiente número en transacción. Conservar las decisiones de B y la publicación anterior. Habilitar listado interno con estado y filtros, y lectura de la versión exacta.
3. Entregar a `B2-01` la salida de versión con sus costos, supuestos, banderas y fecha. Hacer visible en pantalla cuándo se está viendo una revisión anterior.

**Endpoints.** `GET /api/v1/cotizaciones`, `POST /api/v1/cotizaciones`, `GET /api/v1/cotizaciones/{cotizacionId}`, `GET /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}` y `POST /api/v1/cotizaciones/{cotizacionId}/versiones`. [Cálculo y versiones](api-v1.md#cálculo-y-versiones).

**Aceptar cuando.** Guardar y recargar preserva entradas y resultado recalculado. Cambiar la fecha crea versión 2 sin sustituir el dato de la 1. Otro envío desde la base anterior obtiene `409 VERSION_DESACTUALIZADA`.

### A2-03 Envío a revisión

**HU03 y entrega a HU11.** Usa `A2-02`. Implementar el comando en el módulo comercial y enlazarlo desde **Enviar a revisión** en `quote-editor.tsx`.

1. Autenticar permiso de envío, comprobar que la versión pertenece a la cotización y es el borrador vigente. Guardar en transacción su paso a `pendiente_revision` con autor y fecha.
2. Usar el listado de `A2-02` para que B encuentre el registro. La bandeja carga la misma versión y sus advertencias. Conservar el estado al recargar el editor.

**Endpoint.** `POST /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}/envios-a-revision`. [Cálculo y versiones](api-v1.md#cálculo-y-versiones).

**Aceptar cuando.** B encuentra una versión apta y una con advertencia crítica en su consulta `estado=pendiente_revision`. Reenviar con la misma clave devuelve el mismo resultado. Una versión desplazada obtiene `409`.

## Sprint 3 Programación y avance

### A3-01 Programación manual

**HU05.** Depende del detalle de `B1-05`. Reutilizar `ScheduleView` en `src/modules/produccion/production-views.tsx` y `/produccion/[orden]/programacion`. [Orden y producción](modelo-y-contratos.md#orden-y-producción).

1. Cargar o guardar secuencia, proceso, máquina, operario, turno o intervalo, prioridad y fecha prevista. Derivar el ordenamiento de la secuencia, comprobar referencias y registrar responsable y cambio de fecha.
2. Comparar `versionEsperada` y preservar las operaciones con historial y la referencia de saldo final tras el primer avance. Detectar solapes de máquina y operario en servidor. Mostrar aviso con el recurso y el turno permitido. El caso de confirmación con motivo exige la autorización de excepción acordada con Planeamiento.
3. Entregar IDs y objetivos de operación a `A3-02` y mostrar el estado inicial o la programación vigente en la orden de B.

**Endpoints.** `GET /api/v1/ordenes/{ordenId}/programacion` y `PUT /api/v1/ordenes/{ordenId}/programacion`. [Planeamiento y ejecución](api-v1.md#planeamiento-y-ejecución).

**Aceptar cuando.** Guardar una orden pendiente con operaciones válidas la deja programada y conserva el orden al recargar. Un recurso solapado responde `409 CONFLICTO_PROGRAMACION`. Una edición desactualizada y la eliminación de una operación con avances se rechazan conservando el plan anterior.

### A3-02 Asignaciones avances y correcciones

**HU06.** Depende de `A3-01`. Trabajar en `PlantView` y `ProgressView` de `src/modules/produccion/production-views.tsx` y en `/produccion/planta` y `/produccion/[orden]/avances`. [Orden y producción](modelo-y-contratos.md#orden-y-producción).

1. Mostrar asignaciones del operario y el historial permitido por operación. Capturar máquina real, piezas, duración y fecha. Tomar el responsable de la sesión.
2. Registrar avance y actualizar saldo en una transacción. Verificar asignación, orden vigente, cantidad y clave de idempotencia en la escritura. Derivar el saldo de orden de la última operación para contar cada pieza una vez.
3. Implementar ajuste autorizado con motivo, versión y valor corregido. Conservar el original y recalcular el estado efectivo. Compartir la lectura de saldo y eventos con Calidad y liberación de entrega en `B3-02`.

**Endpoints.** `GET /api/v1/planta/asignaciones`, `GET /api/v1/operaciones/{operacionId}/avances`, `POST /api/v1/operaciones/{operacionId}/avances` y `POST /api/v1/avances/{avanceId}/ajustes`. [Planeamiento y ejecución](api-v1.md#planeamiento-y-ejecución).

**Aceptar cuando.** Con 31 de 50 en la última operación, registrar 9 deja 40 y saldo 10. Reintentar conserva 40. Dos envíos simultáneos de 7 sobre saldo 10 producen una sola escritura válida. Un operario ajeno no puede registrar y un ajuste conserva el valor anterior.

### A3-03 Tablero con datos operativos

**HU06.** Depende de `A1-04`, `A3-01` y `A3-02`. Trabajar en `src/modules/inicio/dashboard.tsx` y `/inicio`.

1. Obtener contadores de órdenes y etapas, lista priorizada y eventos autorizados desde producción. Usar filtros de fecha o turno en el servidor. Mostrar estado vacío cuando un indicador todavía carezca de datos.
2. Conservar las tarjetas de Stitch, los enlaces a órdenes y la lectura móvil. Derivar progreso y cantidad de los mismos registros que alimentan detalle y listado.

**Endpoint.** `GET /api/v1/operacion/resumen`. [Planeamiento y ejecución](api-v1.md#planeamiento-y-ejecución).

**Aceptar cuando.** El avance de la ficha anterior actualiza el tablero y el detalle tras recargar. Cambiar el turno ajusta las métricas y un usuario fuera del ámbito no ve esas órdenes.

## Sprint 4 Solicitudes y seguimiento cliente

### A4-01 Solicitudes y bandeja comercial

**HU14.** Usa sesión y archivos de `A1-02`, y conecta el origen real de `A2-02`. Trabajar en `src/modules/portal/portal-views.tsx`, la zona `/portal/solicitudes`, `src/modules/comercial/commercial-views.tsx` y `/comercial/solicitudes`. [Portal y posventa](modelo-y-contratos.md#portal-y-posventa).

1. Crear solicitud con descripción, cantidad, datos de contacto o referencia y anexos opcionales. Resolver empresa desde la sesión. Validar el multipart antes de confirmar y devolver ID, fecha y estado `recibida` a la pantalla. Conservar datos del formulario cuando un archivo falle.
2. Conectar listados y detalles de cliente y Comercial al mismo registro. Aplicar ámbito de empresa y permiso de la acción. Desde el detalle interno, pasar el ID al cotizador para conservar el origen.
3. Autorizar cada descarga por el vínculo de solicitud. Mostrar el estado actualizado proyectado desde el registro y su cotización asociada.

**Endpoints.** `GET /api/v1/portal/solicitudes`, `POST /api/v1/portal/solicitudes`, `GET /api/v1/portal/solicitudes/{solicitudId}`, `GET /api/v1/comercial/solicitudes` y `GET /api/v1/comercial/solicitudes/{solicitudId}`. [Solicitudes y seguimiento](api-v1.md#solicitudes-y-seguimiento).

**Aceptar cuando.** Un envío de A aparece en su portal y en Comercial con el mismo ID. Un reintento con la misma clave conserva un único registro. Un archivo no admitido devuelve `415` y el formulario permite corregir. La empresa B recibe `404` al abrir la solicitud de A.

### A4-02 Cotizaciones publicadas y pedidos propios

**HU15.** Depende de publicación `B2-02`, pedido `B2-03` y entrega `B3-02`. Trabajar en `src/modules/portal/portal-views.tsx` y páginas `/portal`, `/portal/[seccion]` y `/portal/[seccion]/[registro]`. [Portal y posventa](modelo-y-contratos.md#portal-y-posventa).

1. Consultar por empresa activa y proyectar de la publicación vigente código, versión, importe, moneda y fecha aprobada. Dar al portal un objeto propio de lectura.
2. En pedidos, mostrar el estado general y la fecha aprobada. Cuando falte, mostrar **Pendiente de confirmación**. Entregar a `B4-02` la referencia de entrega propia para abrir el formulario de encuesta o incidencia.
3. Usar las consultas de servidor para resumir las solicitudes, cotizaciones y pedidos en el inicio. Aplicar paginación, estado vacío y manejo de recurso no disponible.

**Endpoints.** `GET /api/v1/portal/cotizaciones`, `GET /api/v1/portal/cotizaciones/{cotizacionId}`, `GET /api/v1/portal/pedidos` y `GET /api/v1/portal/pedidos/{pedidoId}`. [Solicitudes y seguimiento](api-v1.md#solicitudes-y-seguimiento).

**Aceptar cuando.** Al crear versión 2 en borrador la empresa sigue viendo únicamente la versión 1 publicada. Una cotización sin publicación da `404`. La respuesta y el HTML del portal exponen solo campos públicos. La fecha interna de fabricación no sustituye la fecha aprobada y un pedido de otra empresa da `404`.

## Sprint 5 Integración y entrega

### A5-01 Acceso portal y PWA

Ejecutar contra datos persistentes de las dos empresas. Repetir inicio, expiración y salida, y verificar aislamiento en listas, detalle, mutaciones y archivos. Completar el recorrido solicitud → cotización → decisión → publicación → pedido y probar que una versión posterior pendiente mantiene el importe anterior. Validar instalación de la PWA en navegador compatible, comprobar el acceso en línea y verificar en móvil y escritorio que las páginas y descargas privadas quedan fuera de caché compartida. Usar las rutas existentes del [contrato](api-v1.md#sprint-5) y conservar comandos y resultados de las pruebas junto a los defectos corregidos. B verifica el tramo de fabricación y campo en `B5-01`.

**Aceptar cuando.** Los dos usuarios pueden completar su recorrido desde el acceso y cada consulta cruzada deja fuera los datos de la otra empresa. La cotización mostrada corresponde a la publicación vigente y la fecha del pedido a su aprobación.
