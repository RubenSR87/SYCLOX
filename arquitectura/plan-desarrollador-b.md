# Plan de implementación del Desarrollador B

B define la matriz de acceso y construye las escrituras del catálogo y las órdenes iniciales. Después implementa aprobación comercial, calidad, materiales y el registro y evaluación de reportes. Cada entrega cubre su vista, caso de uso, endpoints y pruebas, con revisión de A en los puntos de integración.

## Sprint 1 Matriz de acceso catálogo y órdenes

**Asignación de FGAP120.** HU13 1.1, HU01 2.1–2.6 y HU04 4.1, 4.2, 4.4 y 4.5. Total documentado de **55 horas**.

| Orden de trabajo | Qué implementar y dónde | Endpoints y comprobación |
| --- | --- | --- |
| **1.1 · Matriz de acceso, 3 h** | Completar la matriz por acción, recurso y ámbito. Dejar explícitas las diferencias entre ver una ficha, leer un plano, editar, aprobar y publicar. Entregar a A los roles de prueba y los permisos por operación confirmados. | A implementa `GET /api/v1/sesion` y la comprobación de acceso. B aporta los casos permitidos y denegados para las rutas de los módulos. |
| **2.1–2.2 · Modelo y alta de catálogo** | Modelar número de parte, material, dimensiones, procesos y descripción. Conectar `src/modules/catalogo/part-form.tsx` al caso de alta y edición. Compartir con A ID, número de parte, atributos y versión del registro. | `POST /api/v1/catalogo/componentes` y `PATCH /api/v1/catalogo/componentes/{componenteId}`. Probar que se guarda una ficha válida y se rechazan datos mínimos faltantes. |
| **2.3–2.6 · Plano vigente y validaciones** | Asociar el plano privado, registrar revisión, validar acceso y guardar autor y fecha del cambio. Probar partes duplicadas, formato inválido, exceso de tamaño y edición por un usuario sin permiso. **HU01 suma 31 h.** | `PUT /api/v1/catalogo/componentes/{componenteId}/plano-vigente`. A usa `GET /api/v1/archivos/{archivoId}` para comprobar la lectura autorizada. Una carga rechazada conserva la revisión vigente. |
| **4.1, 4.2, 4.4 y 4.5 · Orden inicial, 21 h** | Modelar pedido aceptado, orden, cliente, componente y cantidades. Preparar pedidos aceptados de prueba. Conectar alta, edición y detalle en `src/modules/produccion/order-views.tsx`. Derivar empresa y alcance del pedido. Compartir con A estado inicial, cantidad, saldo, fecha y prioridad. | `GET /api/v1/pedidos-aceptados`, `POST /api/v1/ordenes`, `GET /api/v1/ordenes/{ordenId}` y `PATCH /api/v1/ordenes/{ordenId}`. Rechazar pedido sin aceptación, datos incompletos, duplicidad y cambios fuera del estado permitido. |

**Punto de encuentro con A.** A aplica en servidor la matriz que B prepara y conecta la lectura de catálogo y órdenes. B publica primero los contratos de los datos de ejemplo y trabaja las mutaciones. La prueba integrada de A comprueba que una ficha y una orden que B registró se pueden consultar con el permiso correcto. [Contratos del Sprint 1](api-v1.md#sprint-1).

## Sprint 2 Aprobación y continuidad de órdenes HU11 y HU04

1. **Construir la bandeja.** Conectar `src/modules/comercial/approval-view.tsx` a `GET /api/v1/cotizaciones?estado=pendiente_revision` y al detalle de versión de A. Mostrar desglose, supuestos, advertencias y fecha de la versión exacta.
2. **Registrar decisiones.** Implementar `POST /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}/decisiones`. Aplicar los permisos, registrar quién decidió y cuándo, y exigir motivo en observación o rechazo. Probar que una advertencia crítica pendiente, una fecha sin confirmar o un rol de consulta impiden aprobar. Un precio o fecha modificados requieren una versión nueva del circuito de A.
3. **Preparar y publicar.** Implementar `GET /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}/vista-publicacion` y `POST /api/v1/cotizaciones/{cotizacionId}/versiones/{versionId}/publicaciones`. Vincular la publicación a la aprobación exacta y entregar a A el objeto que consumirá el portal. Probar que la versión 1 publicada sigue siendo la visible cuando se crea la versión 2 en borrador.
4. **Completar el vínculo con fabricación.** Implementar `POST /api/v1/pedidos-aceptados` para registrar la aceptación verificada, por referencia manual de un pedido o vinculada a una versión aprobada. Conectar el resultado con el alta de orden que ya se inició en S1. La publicación y la aceptación del pedido dejan registros distintos.

**Cruce con A.** Pactar versión, moneda, importe, advertencias y fecha antes de implementar la decisión. Ejecutar juntos borrador → revisión → aprobación → publicación → pedido aceptado → orden. [Contratos del Sprint 2](api-v1.md#sprint-2).

## Sprint 3 Calidad materiales y trazabilidad HU07 y HU08

1. **Inspección y evidencia.** En `src/modules/calidad`, implementar `GET` y `POST /api/v1/calidad/inspecciones`, `GET /api/v1/calidad/inspecciones/{inspeccionId}` y `PUT /api/v1/calidad/inspecciones/{inspeccionId}/certificado`. Conectar bandeja, alta y detalle. Validar vínculo con la orden o componente y distinguir un certificado pendiente de uno adjunto.
2. **Bloqueo de entrega.** Implementar `POST /api/v1/calidad/inspecciones/{inspeccionId}/regularizaciones` y `POST /api/v1/ordenes/{ordenId}/entregas`. Autorizar y registrar el resultado con la misma transacción que comprueba la condición de entrega. Guardar la referencia de la pieza, lote o ítem entregado para Posventa. Probar primero el rechazo con una no conformidad y luego el acceso de un usuario autorizado tras la regularización.
3. **Consumo y corrección.** En `src/modules/materiales`, implementar `GET` y `POST /api/v1/ordenes/{ordenId}/consumos` y `POST /api/v1/consumos/{consumoId}/ajustes`. Validar unidad, cantidad positiva, orden vigente y corrección con motivo. Probar un reintento de alta y conservar el valor anterior en la corrección. Agrupar el total por material y unidad.
4. **Consulta de trazabilidad.** Implementar `GET /api/v1/trazabilidad` por orden o componente. Incorporar avances compartidos por A, inspecciones, consumos y entrega disponibles. Conectar la vista de consulta y facilitar a A la lectura desde el historial de ficha. Una orden sin historial devuelve su estado y los eventos existentes.

**Cruce con A.** Pactar IDs de orden y operación, estado de ejecución y permiso de entrega. B prueba que la salida de producción depende de Calidad. A comprueba que el detalle de producción refleja el estado y los registros asociados. [Contratos del Sprint 3](api-v1.md#sprint-3).

## Sprint 4 Reportes encuestas y evaluación técnica HU09 HU10 y HU12

1. **Recibir información de campo.** En `src/modules/posventa/post-sale-views.tsx`, conectar `GET` y `POST /api/v1/posventa/reportes`, `GET /api/v1/posventa/reportes/{reporteId}` y `PATCH /api/v1/posventa/reportes/{reporteId}/vinculo`. Guardar fuente, fecha, horas si se conocen y vínculos disponibles. Señalar vínculo pendiente cuando falte una referencia y conservar el origen al completarla.
2. **Recibir encuestas e incidencias de clientes.** En `src/modules/portal/report-views.tsx`, implementar `GET` y `POST /api/v1/portal/reportes` y `GET /api/v1/portal/reportes/{reporteId}`. Usar las referencias de entrega que A muestra al cliente y volver a comprobar esa relación en servidor. Conectar evidencia opcional y confirmación con número de reporte. Verificar reporte sin horas, envío repetido y rechazo de una referencia de otra empresa.
3. **Validar y devolver conocimiento técnico.** Implementar `GET` y `POST /api/v1/posventa/reportes/{reporteId}/evaluaciones`. Mostrar el dato original junto a la decisión del especialista y conservar historial y motivo. Admitir aclaración pendiente. Vincular una recomendación validada al reporte o componente y exponer el evento en la trazabilidad autorizada.

**Cruce con A.** A entrega el actor del portal y la proyección del pedido. B devuelve ID y estado visible de reporte y conserva las conclusiones internas en el módulo autorizado. Cerrar con el cliente que reporta una entrega propia y el especialista que revisa evidencia y registra una evaluación sin reescribir el reporte. [Contratos del Sprint 4](api-v1.md#sprint-4).

## Sprint 5 Integración y entrega

B lidera la prueba pedido aceptado → orden → avance → inspección → regularización → entrega → reporte → recomendación. Preparar datos reproducibles para estado pendiente, bloqueo de calidad y evidencia opcional. Verificar el vínculo entre orden, pieza, lote y empresa, y que el módulo muestra solo eventos registrados. Repetir un envío de consumo o reporte y comprobar que conserva un único registro. A revisa el acceso cruzado, y B corrige los defectos de sus módulos y consolida la evidencia de aceptación con A.
