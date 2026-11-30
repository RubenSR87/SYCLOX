# Plan de implementación del Desarrollador A

A lleva el acceso y las consultas del Sprint 1, el cálculo comercial, la ejecución de planta y las solicitudes y consultas del portal. Cada entrega conecta una vista que ya existe en SYCLOX con su caso de uso, el contrato HTTP y una prueba que cubre la regla de negocio. Los tiempos de S1 provienen de FGAP120. El [flujo XP](flujo-xp.md) organiza las tandas posteriores.

## Sprint 1 Acceso catálogo y listado de órdenes

**Asignación de FGAP120.** HU13 1.2–1.5, HU02 3.1–3.5 y HU04 4.3 y 4.6. Total documentado de **56 horas**.

| Orden de trabajo | Qué implementar y dónde | Endpoints y comprobación |
| --- | --- | --- |
| **1.2–1.3 · Identidad y sesión, 12 h** | Acordar con B la empresa por cuenta y el contrato de actor. Modelar usuarios, empresas y sesión con la biblioteca ratificada. Conectar `access-view.tsx` al proveedor. Usar cuenta habilitada, mensaje genérico y salida de sesión con redirección al acceso. | `GET /api/v1/sesion` y las rutas de inicio y cierre del proveedor. Con Better Auth, `POST /api/auth/sign-in/email` y `POST /api/auth/sign-out`. Probar acceso con cuenta activa y cierre efectivo. |
| **1.4–1.5 · Autorización y pruebas, 13 h** | Implementar en servidor la resolución de actor, sesión, permisos y pertenencia a empresa. Aplicarla a consultas, escrituras y archivos. Usar la matriz que entrega B. | `GET /api/v1/archivos/{archivoId}`. Probar credenciales incorrectas, cuenta inactiva, sesión vencida y acceso cruzado con dos empresas. Una ficha legible puede contener un plano que el actor no tiene permiso de abrir. |
| **3.1–3.5 · Consulta de catálogo, 21 h** | Reemplazar la lectura de ejemplo en `catalog-views.tsx`. Resolver búsqueda por parte o descripción, filtros, ficha, revisión vigente e historial existente. Presentar búsqueda vacía y ficha sin historial. Conectar el acceso al plano privado cuando corresponda. | `GET /api/v1/catalogo/componentes`, `GET /api/v1/catalogo/componentes/{componenteId}` y `GET /api/v1/catalogo/componentes/{componenteId}/historial`. Las consultas funcionan con las altas de B y omiten referencias fuera del ámbito. |
| **4.3 y 4.6 · Listado y prueba integrada, 10 h** | Conectar `production-views.tsx` y `order-collection.tsx` al resumen acordado con B. Añadir estado, fecha, prioridad y paginación. Integrar la ruta de detalle que implementa B. | `GET /api/v1/ordenes`. Con un pedido aceptado, B crea la orden y A comprueba que aparece en el listado autorizado con estado inicial y saldo correctos. Probar filtros que devuelven cero resultados. |

**Punto de encuentro con B.** B entrega la matriz mínima y el modelo de componente y orden. A comparte la firma de autorización y el formato de lectura antes de conectar la base de datos. Mientras tanto, ambos usan los mismos datos de prueba y verifican por separado sus casos de uso. El sprint cierra al iniciar sesión, consultar una ficha de B con un plano autorizado, abrir una orden emitida por B y cerrar sesión. [Contratos del Sprint 1](api-v1.md#sprint-1).

## Sprint 2 Cálculo y borradores HU03

1. **Definir el cálculo.** En `src/modules/comercial`, extraer el cálculo de `quote-editor.tsx` a una función del servidor que acepte cantidad, moneda, materiales, procesos, tiempos, costos, margen y supuestos. Documentar cómo redondear por unidad y lote. Resolver `POST /api/v1/cotizaciones/calcular`. Probar el ejemplo de US$ 365.50 por unidad, 20% sobre costo y 12 unidades, que da US$ 438.60 por unidad y US$ 5,263.20 por lote. Cubrir costos faltantes y desactualizados.
2. **Guardar borradores y versiones.** Implementar `GET` y `POST /api/v1/cotizaciones`, `GET /api/v1/cotizaciones/{cotizacionId}` y `GET /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}`. Usar `POST /api/v1/cotizaciones/{cotizacionId}/versiones` para guardar otra revisión. Conectar el editor y la lista de `commercial-views.tsx`. Guardar el desglose calculado, la fecha y los supuestos de la versión. Aceptar una referencia EMITE ingresada manualmente cuando exista.
3. **Entregar a revisión.** Conectar **Enviar a revisión** a `POST /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}/envios-a-revision`. B consume la misma versión y usa el filtro `estado=pendiente_revision`. Preparar un caso de versión apta y uno con advertencia crítica para demostrar que B los distingue.

**Cruce con B.** A conserva cálculo, borrador y envío a revisión. B registra decisiones y publicación. Fijar juntos `versionId`, fecha propuesta, importe, moneda y advertencias antes de construir la pantalla del aprobador. Para probar el origen por solicitud se puede usar una solicitud de ejemplo hasta que HU14 quede conectada en S4. [Contratos del Sprint 2](api-v1.md#sprint-2).

## Sprint 3 Programación y avances HU05 y HU06

1. **Programar la orden.** Sobre el modelo de B, implementar `GET` y `PUT /api/v1/ordenes/{ordenId}/programacion`. Conectar la pantalla de programación con secuencia, máquina, operario, fecha o turno, prioridad y ajuste de fecha prevista. Mostrar conflictos de recurso para que Planeamiento revise. Probar cruces de máquina y operario, una orden cerrada y preservación de una operación que ya tiene avances.
2. **Registrar lo ejecutado.** Implementar `GET /api/v1/planta/asignaciones` y `GET` y `POST /api/v1/operaciones/{operacionId}/avances`. Conectar **Registrar avance** con máquina, piezas, tiempo y confirmación. Validar la asignación y el saldo en la transacción. En un lote de 50 con 31 registradas, un avance de 9 deja 40 registradas. El mismo envío repetido deja el total en 40.
3. **Consultar y ajustar.** Implementar `POST /api/v1/avances/{avanceId}/ajustes`. Conservar valor anterior, motivo, autor y fecha. Usar `GET /api/v1/operacion/resumen` para reemplazar en `src/modules/inicio/dashboard.tsx` los indicadores de ejemplo que ya tengan datos de origen.

**Cruce con B.** A comparte ID de orden, operación y estado de ejecución. B devuelve resultado de calidad, consumos y bloqueo de entrega. Verificar juntos dos avances simultáneos que intentan superar el saldo y una consulta de trazabilidad con eventos de A y B. [Contratos del Sprint 3](api-v1.md#sprint-3).

## Sprint 4 Solicitudes y seguimiento del portal HU14 y HU15

1. **Crear y consultar solicitudes.** Implementar `GET` y `POST /api/v1/portal/solicitudes` y `GET /api/v1/portal/solicitudes/{solicitudId}`. Conectar formulario, lista y detalle en `src/modules/portal/portal-views.tsx`. Obtener la empresa de la sesión. Validar cantidad, referencia, contacto y adjuntos. Un archivo inválido mantiene el formulario disponible para corregir y un reintento del mismo envío conserva el identificador.
2. **Integrar Comercial.** Implementar `GET /api/v1/comercial/solicitudes` y `GET /api/v1/comercial/solicitudes/{solicitudId}`. Conectar la bandeja con la solicitud del portal y permitir que sirva de origen a una cotización. Reutilizar la autorización de archivos.
3. **Mostrar lo publicado y los pedidos propios.** Implementar lista y detalle en `GET /api/v1/portal/cotizaciones` y `GET /api/v1/portal/cotizaciones/{cotizacionId}`, y en `GET /api/v1/portal/pedidos` y `GET /api/v1/portal/pedidos/{pedidoId}`. Proyectar solo importes, estados y fechas autorizados. Mostrar **Pendiente de confirmación** cuando falte la fecha aprobada.

**Cruce con B.** Consumir la publicación que produjo HU11 y proporcionar a B las referencias de entregas visibles en el detalle del pedido. B las usa para su formulario de reportes. Cerrar con dos empresas de prueba y comprobar que el cliente ve su solicitud, su propuesta publicada y su pedido. Confirmar que el borrador y el desglose de costos quedan fuera de la vista cliente. [Contratos del Sprint 4](api-v1.md#sprint-4).

## Sprint 5 Integración y entrega

A lidera el recorrido acceso → solicitud → cotización publicada → pedido, con B como revisor. Probar sesión vencida durante una operación, navegación móvil y acceso a listas, detalles y archivos con dos empresas distintas. Validar el manifiesto y la instalación en un navegador compatible con el entorno disponible. Confirmar que el portal conserva el precio y la fecha de la versión publicada cuando existe un borrador posterior. Corregir defectos de los módulos de A y registrar el resultado y los pendientes en la revisión conjunta de las 15 historias.
