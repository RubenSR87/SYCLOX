# Contrato de API de SYCLOX

Este es el contrato de implementación de las 15 historias. Las operaciones se incorporan por sprint a partir de la interfaz actual. Las URLs de las pantallas siguen el [mapa de vistas](mapa-vistas.md). **Las rutas HTTP de este contrato están planificadas.**

## Convenciones

- **Dónde se implementa.** Los endpoints de dominio usan Route Handlers en `src/app/api/v1/.../route.ts`. Cada handler interpreta la petición, obtiene el actor y delega al caso de uso de `src/modules/<módulo>`. Una página de servidor llama al mismo caso de uso directamente. Una interacción desde el navegador puede usar el endpoint o una Server Action que delegue a ese mismo caso de uso. La URL de la pantalla y la API tienen responsabilidades distintas. [Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers), [Next.js como servidor para la interfaz](https://nextjs.org/docs/app/guides/backend-for-frontend).
- **Sesión y alcance.** Requerir sesión activa y permiso para cada operación protegida. Resolver la empresa cliente desde la sesión y validar la pertenencia al consultar, modificar o descargar. El portal recibe objetos acotados a los campos que puede ver. Los permisos descritos por acción se asignan a perfiles usando la matriz de B. Usar `Cache-Control: private, no-store` en respuestas privadas y excluirlas de la caché de la PWA. Las mutaciones con cookie validan origen según la política de la aplicación y del proveedor. [Autenticación y autorización en Next.js](https://nextjs.org/docs/app/guides/authentication).
- **Identificadores y tipos.** Los parámetros `{componenteId}`, `{pedidoId}`, `{ordenId}` y similares son IDs opacos. Campos como `numeroParte` y `numeroOrden` se muestran al usuario. Las pantallas que usan esos números en la URL resuelven el ID mediante la consulta autorizada. Usar `YYYY-MM-DD` para fechas de negocio y marcas ISO 8601 en UTC para auditoría. Las piezas se cuentan con enteros. Importes, porcentajes y cantidades fraccionarias viajan como cadenas decimales con punto. Los importes incluyen `moneda`. Los IDs, estados efectivos y responsables los determina el servidor.
- **Respuestas de dominio.** Consulta o modificación exitosa devuelve `200` con `{"data": ...}`. Alta devuelve `201` y `Location` cuando el recurso creado tiene una ruta de lectura. Listados devuelven `{"data": [...], "meta": {"pagina": 1, "limite": 25, "total": 30}}`. Validar filtros en servidor y ordenar de forma estable. El límite inicial propuesto es 25 por página y máximo 100.
- **Errores de dominio.** Usar `application/problem+json` con `title`, `status`, `code` y, si aplica, `errors` por campo. Usar `400` para petición ilegible, `401` para sesión ausente o inválida, `403` para falta del permiso de la operación, `404` para un recurso inexistente o fuera del ámbito, `409` para conflictos de negocio, concurrencia o repetición incompatible, `413` para tamaño excedido, `415` para formato no permitido y `422` para campos inválidos. Un rechazo de credenciales sigue el formato seguro del proveedor de autenticación. [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html).
- **Reintentos y concurrencia.** En altas operativas y decisiones marcadas con `Idempotency-Key`, el servidor identifica la petición por actor, ámbito, operación y clave. Tras autorizar, devuelve el resultado original si el contenido coincide y responde `409 CLAVE_REUTILIZADA` si cambia. La clave y el resultado deben quedar coordinados con la escritura para admitir reintentos simultáneos. La lectura de registros editables devuelve `version`. El cambio envía ese valor como `versionEsperada` y recibe `409 VERSION_DESACTUALIZADA` si el registro cambió entre la lectura y la escritura. Las versiones comerciales usan además la referencia `versionBaseId`.
- **Archivos.** En servidor, validar tamaño, tipo permitido y contenido. Asociar cada archivo a su recurso y conceder lectura por ese vínculo. Los envíos multipart de solicitudes y reportes usan `datos` como parte JSON y `archivos` como parte repetible. Validar todo antes de confirmar y limpiar cargas temporales si falla el registro. Los límites y formatos concretos se acuerdan con el equipo antes de integrar cada historia. Los adjuntos de negocio se almacenan en privado.

En las tablas, agrega `/api/v1` a cada ruta relativa. La integración de la sesión del proveedor es la excepción y se identifica con su ruta completa.

## Campos compartidos entre A y B

Estos campos son el punto de partida para las pruebas y las pantallas que comparten datos. A y B los mantienen juntos en el contrato. El modelo de persistencia puede contener otros campos. Cada endpoint proyecta los que necesita su usuario.

| Registro | Campos mínimos del contrato | Cruce |
| --- | --- | --- |
| Sesión | `usuario.id`, `ambito` (`interno` o `cliente`), `empresa.id` cuando corresponda, `permisos`. | A resuelve el contexto. B acuerda los permisos de cada acción del servidor. |
| Componente | `id`, `numeroParte`, `descripcion`, `materialId`, `procesoIds`, `version`, `planoVigente` si el actor lo puede ver. | B guarda y devuelve las referencias. A las usa en el listado y la ficha. |
| Orden | `id`, `numeroOrden`, `pedidoId`, `componenteId`, `cantidad`, `saldo`, `fechaRequerida`, `prioridad`, `estado`, `version`. | B crea con estado `pendiente` y saldo inicial igual a cantidad. A usa el mismo resumen para listar y reflejar avances. |
| Versión de cotización | `id`, `cotizacionId`, `numero`, `estado`, `moneda`, `cantidad`, `importeTotal`, `fechaPropuesta`, `desglose`, `advertencias`. Cada advertencia contiene `codigo`, `mensaje` y `bloqueaAprobacion`. | A calcula y guarda. B decide sobre esta versión exacta y arma la salida publicable. |
| Entrega referenciada | `id`, `pedidoId`, `ordenId`, `componenteId`, `fechaEntrega` y referencia de pieza, lote o ítem. | B registra el vínculo en servidor. A proyecta el ID y la referencia visible en el pedido cliente. Posventa verifica el vínculo al recibir el reporte. |

## Sprint 1

### Identidad y documentos HU13 y HU02

| Método y ruta | Responsable | Entrada y respuesta | Regla a probar |
| --- | --- | --- | --- |
| `POST /api/auth/sign-in/email` | A | `email` y `password`. El proveedor establece la sesión por cookie. | Cuenta activa y credenciales válidas. Error genérico para credenciales inválidas. |
| `POST /api/auth/sign-out` | A | Cookie de sesión. El proveedor confirma el cierre y retira la cookie. | La sesión cerrada deja de autorizar operaciones protegidas. |
| `GET /sesion` | A | Cookie activa → `usuario`, `ambito`, `empresa` si corresponde y permisos para navegación. | Vencimiento o revocación responden `401`. La lectura omite secretos y tokens. |
| `GET /archivos/{archivoId}` | A | ID privado → archivo y cabeceras de descarga. | Autorizar el plano, certificado o evidencia por su recurso asociado. Responder `404` para un recurso ajeno. |

Las dos rutas de acceso de `/api/auth` aplican si se ratifica Better Auth. El handler de la biblioteca en `src/app/api/auth/[...all]/route.ts` maneja credenciales, cookies y formato de respuesta. Si se adopta otra biblioteca, registrar sus equivalentes en este contrato. La recuperación de acceso se mantiene como diseño hasta que se acuerde su alcance. [Integración de Better Auth con Next.js](https://better-auth.com/docs/integrations/next), [correo y contraseña en Better Auth](https://better-auth.com/docs/authentication/email-password).

### Catálogo HU01 y HU02

| Método y ruta | Responsable | Entrada y respuesta | Regla a probar |
| --- | --- | --- | --- |
| `GET /catalogo/componentes` | A | `q`, `materialId`, `procesoId`, paginación → fichas resumidas. | Buscar parte o descripción. Resultado vacío si no hay coincidencias. |
| `GET /catalogo/componentes/{componenteId}` | A | Componente autorizado → medidas, materiales, procesos y plano vigente visible si corresponde. | El permiso para consultar la ficha puede diferir del permiso para abrir el plano. |
| `GET /catalogo/componentes/{componenteId}/historial` | A | Historial paginado → referencias existentes a cotizaciones y fabricación. | Entregar lista vacía si faltan antecedentes. Filtrar referencias no autorizadas. |
| `POST /catalogo/componentes` | B | `numeroParte`, descripción, material, dimensiones con unidades y procesos → componente. | Validar obligatorios y unicidad en el ámbito acordado. Duplicado responde `409 PARTE_DUPLICADA`. |
| `PATCH /catalogo/componentes/{componenteId}` | B | Campos editables y `versionEsperada` → ficha actualizada. | Restringir la edición y conservar autor y fecha del cambio. |
| `PUT /catalogo/componentes/{componenteId}/plano-vigente` | B | `revision`, `versionEsperada` y archivo multipart o referencia ya autorizada → revisión y `archivoId`. | Queda una sola revisión vigente. Una carga inválida conserva la revisión anterior. |

### Órdenes iniciales HU04

| Método y ruta | Responsable | Entrada y respuesta | Regla a probar |
| --- | --- | --- | --- |
| `GET /pedidos-aceptados` | B | Empresa autorizada, referencia y paginación → pedidos aceptados disponibles para emitir orden. | En S1 usa datos de prueba persistentes. B habilita el alta manual en S2. |
| `GET /ordenes` | A | `estado`, `desde`, `hasta`, `prioridad`, paginación → orden, cliente autorizado, componente, cantidad, saldo y fecha. | Progreso inicial coherente y filtros por estado, fecha y prioridad. |
| `POST /ordenes` | B | `pedidoId`, `componenteId`, cantidad, `fechaRequerida`, prioridad → orden con estado inicial. Admite `Idempotency-Key`. | Obtener empresa del pedido aceptado, validar componente y saldo. Duplicidad o pedido inválido responde `409`. |
| `GET /ordenes/{ordenId}` | B | ID autorizado → detalle y estado de la orden, saldo y referencia de pedido. | Lectura con el contrato compartido usado por A en el listado. |
| `PATCH /ordenes/{ordenId}` | B | Campos editables según estado y `versionEsperada` → orden actualizada. | Conservar la coherencia con el pedido. Las transiciones de producción y entrega pasan por sus casos de uso. |

## Sprint 2

### Cálculo y versiones HU03

| Método y ruta | Responsable | Entrada y respuesta | Regla a probar |
| --- | --- | --- | --- |
| `GET /cotizaciones` | A | `estado`, `solicitudId`, `componenteId`, paginación → referencias internas, versiones y estado. | B usa `estado=pendiente_revision` con permiso de revisión para su bandeja. |
| `POST /cotizaciones/calcular` | A | Origen, cantidad, materiales, procesos, tiempos, costos, moneda, margen y supuestos → desglose, importe preliminar y advertencias. | Cálculo reproducible. Si faltan datos, mostrar qué está pendiente y aceptar supuestos manuales declarados. |
| `POST /cotizaciones` | A | Origen de componente o solicitud, datos y supuestos, cantidades, fecha propuesta y referencia comercial opcional → cotización y primera versión. Admite `Idempotency-Key`. | Recalcular en servidor. Guardar como borrador y registrar la referencia EMITE cuando exista. |
| `GET /cotizaciones/{cotizacionId}` | A | ID autorizado → cabecera, estado y referencias de versiones. | Los borradores solo salen por la consulta interna. |
| `GET /cotizaciones/{cotizacionId}/versiones/{versionId}` | A | IDs relacionados → versión exacta, desglose y advertencias. | La bandeja de B puede revisar la misma versión que generó A. |
| `POST /cotizaciones/{cotizacionId}/versiones` | A | `versionBaseId`, datos y supuestos actualizados → nueva versión en borrador. Admite `Idempotency-Key`. | Conservar la versión previa. Si la base de edición quedó obsoleta, responder `409`. |
| `POST /cotizaciones/{cotizacionId}/versiones/{versionId}/envios-a-revision` | A | Versión existente → pendiente de revisión. Admite `Idempotency-Key`. | Permitir revisión de la versión exacta y conservar sus advertencias. |

### Decisiones y continuidad de órdenes HU11 y HU04

| Método y ruta | Responsable | Entrada y respuesta | Regla a probar |
| --- | --- | --- | --- |
| `POST /cotizaciones/{cotizacionId}/versiones/{versionId}/decisiones` | B | `resultado` (aprobar, observar o rechazar), confirmación de fecha y motivo cuando proceda → decisión auditada. Admite `Idempotency-Key`. | Aprobar solo cuando la versión está lista y la fecha corresponde a la propuesta revisada. Si se ajusta precio o fecha, generar otra versión. |
| `GET /cotizaciones/{cotizacionId}/versiones/{versionId}/vista-publicacion` | B | Versión y permiso de publicación → proyección para el cliente y estado de elegibilidad. | La vista previa contiene únicamente los campos publicables. |
| `POST /cotizaciones/{cotizacionId}/versiones/{versionId}/publicaciones` | B | Versión exacta aprobada → publicación activa. Admite `Idempotency-Key`. | Comprobar permiso de publicación y aprobación vigente. Una nueva versión en borrador sigue fuera del portal. |
| `POST /pedidos-aceptados` | B | Empresa autorizada, referencia y fecha de aceptación, renglones de componente y cantidades. Versión aprobada de origen opcional → pedido aceptado. Admite `Idempotency-Key`. | Registrar aceptación verificada por el equipo. Una referencia externa puede registrarse manualmente. Validar que la versión asociada pertenezca a esa empresa. |

La publicación informa el resultado comercial. La aceptación del pedido es una acción distinta. Guardar revisión, aprobación y publicación con ID de versión, actor y fecha. La publicación permanece asociada a su propia versión cuando aparece un borrador posterior. Las decisiones y publicaciones se prueban con transacciones y restricciones para impedir duplicados.

## Sprint 3

### Planeamiento y ejecución HU05 y HU06

| Método y ruta | Responsable | Entrada y respuesta | Regla a probar |
| --- | --- | --- | --- |
| `GET /ordenes/{ordenId}/programacion` | A | Orden autorizada → operaciones ordenadas, recurso, operario, turno, prioridad y versión. | Mostrar programación vigente o lista vacía. |
| `PUT /ordenes/{ordenId}/programacion` | A | Operaciones con secuencia, máquina, operario, fecha o turno, prioridad, fecha prevista y `versionEsperada` → programación. | Detectar conflictos de máquina u operario y mantener la revisión humana. Preservar operaciones con historial. |
| `GET /planta/asignaciones` | A | Fecha o turno → operaciones autorizadas para el operario de la sesión. | El operario ve sus asignaciones. La consulta de planificación usa permisos de Planeamiento. |
| `GET /operaciones/{operacionId}/avances` | A | Operación autorizada → historial cronológico, cantidad y saldo. | Conservar referencias a los ajustes y quién registró cada evento. |
| `POST /operaciones/{operacionId}/avances` | A | Máquina, cantidad, duración y fecha de ejecución → avance y saldo. Requiere `Idempotency-Key`. | Verificar asignación, orden vigente y saldo en la misma transacción. Bloquear cantidades fuera del saldo. |
| `POST /avances/{avanceId}/ajustes` | A | Cantidad o duración corregida, motivo y `versionEsperada` → ajuste auditable. Requiere `Idempotency-Key`. | Conservar el avance original y actualizar saldos con el permiso de corrección. |
| `GET /operacion/resumen` | A | Turno o fecha y ámbito autorizado → indicadores de órdenes, etapas y eventos registrados. | Los valores se derivan de registros reales. Los indicadores sin datos quedan pendientes o vacíos. |

El conflicto de programación devuelve `409 CONFLICTO_PROGRAMACION` con advertencias pertinentes al actor. Si la política de Planeamiento permite confirmarlo, se reintenta con un motivo y la versión revisada. Los bloqueos por estado o falta de autorización siguen vigentes.

### Calidad, materiales y trazabilidad HU07 y HU08

| Método y ruta | Responsable | Entrada y respuesta | Regla a probar |
| --- | --- | --- | --- |
| `GET /calidad/inspecciones` | B | `ordenId` o `componenteId`, resultado y paginación → inspecciones autorizadas. | Consultar registros existentes y filtrar evidencia por permiso. |
| `POST /calidad/inspecciones` | B | Orden o componente, fecha de inspección, resultado y observaciones → inspección. Admite `Idempotency-Key`. | Validar el vínculo y registrar al responsable desde sesión. El certificado puede quedar pendiente. |
| `GET /calidad/inspecciones/{inspeccionId}` | B | Inspección autorizada → resultado, estado de certificado y referencia accesible si existe. | Diferenciar pendiente, conforme y no conforme. |
| `PUT /calidad/inspecciones/{inspeccionId}/certificado` | B | Archivo o referencia autorizada y `versionEsperada` → certificado vinculado. | Conservar permiso y estado del documento asociado. |
| `POST /calidad/inspecciones/{inspeccionId}/regularizaciones` | B | Resultado, motivo, evidencia si aplica y `versionEsperada` → regularización auditada. Admite `Idempotency-Key`. | La regularización exige permiso y conserva la inspección original. |
| `GET /trazabilidad` | B | Exactamente uno entre `ordenId` y `componenteId` → eventos autorizados y ordenados por fecha. | Mostrar únicamente eventos efectivamente registrados. |
| `POST /ordenes/{ordenId}/entregas` | B | Fecha, referencia y pieza, lote o ítem entregado → entrega vinculada al pedido. Admite `Idempotency-Key`. | Validar entrega y liberación en la misma transacción. Una no conformidad sin regularizar responde `409 CALIDAD_BLOQUEA_ENTREGA`. |
| `GET /ordenes/{ordenId}/consumos` | B | Orden autorizada → consumos, previsto si existe y totales por material y unidad. | Mostrar valores de referencia y registrados con sus unidades, agrupados correctamente. |
| `POST /ordenes/{ordenId}/consumos` | B | Material, unidad, cantidad positiva y fecha → consumo. Requiere `Idempotency-Key`. | La orden debe estar vigente. Un reintento idéntico conserva un solo movimiento. |
| `POST /consumos/{consumoId}/ajustes` | B | Cantidad corregida, motivo y `versionEsperada` → ajuste con valor anterior. Requiere `Idempotency-Key`. | Guardar la corrección autorizada y recalcular el total por orden. |

## Sprint 4

### Solicitudes y seguimiento del portal HU14 y HU15

| Método y ruta | Responsable | Entrada y respuesta | Regla a probar |
| --- | --- | --- | --- |
| `GET /portal/solicitudes` | A | Estado y paginación → solicitudes de la empresa activa. | El filtro se aplica después de delimitar el ámbito por sesión. |
| `POST /portal/solicitudes` | A | Multipart con descripción, cantidad, contacto o referencia y documentos opcionales → ID, fecha y estado inicial. Requiere `Idempotency-Key`. | Empresa por sesión. Tras registrar, el requerimiento queda disponible en la bandeja comercial. |
| `GET /portal/solicitudes/{solicitudId}` | A | ID propio → solicitud, estado y adjuntos visibles. | El detalle ajeno responde `404`. |
| `GET /comercial/solicitudes` | A | Estado, empresa autorizada y paginación → bandeja interna. | Usar la misma solicitud que creó el portal y aplicar permiso comercial. |
| `GET /comercial/solicitudes/{solicitudId}` | A | ID autorizado → solicitud y datos necesarios para abrir el cotizador. | Validar la lectura de anexos por el vínculo autorizado. |
| `GET /portal/cotizaciones` | A | Paginación → cotizaciones con publicación activa de la empresa. | Excluir borradores y versiones aprobadas sin publicación. |
| `GET /portal/cotizaciones/{cotizacionId}` | A | ID propio → código, versión publicada, importe, moneda y fecha aprobada asociada. | Resolver la versión por publicación activa. Excluir costo interno, márgenes y datos de revisión. |
| `GET /portal/pedidos` | A | Estado y paginación → pedidos propios con resumen público. | Usar únicamente estados autorizados para el cliente. |
| `GET /portal/pedidos/{pedidoId}` | A | ID propio → código, estado, fecha aprobada o pendiente y referencias entregadas para reportar. | Excluir planificación interna y mostrar pendiente si falta fecha validada. |

El inicio del portal se compone a partir de estas consultas de servidor. Los adjuntos autorizados usan `GET /archivos/{archivoId}`. Cuando un adjunto es inválido, el formulario conserva sus datos y señala qué corregir.

### Reportes, encuestas y validación HU09, HU10 y HU12

| Método y ruta | Responsable | Entrada y respuesta | Regla a probar |
| --- | --- | --- | --- |
| `GET /portal/reportes` | B | Estado y paginación → reportes propios, con ID y estado visible. | Delimitar por empresa autenticada. |
| `POST /portal/reportes` | B | Multipart con pedido o entrega propia, tipo, valoración u observación, horas opcionales y evidencia opcional → reporte pendiente. Requiere `Idempotency-Key`. | Comprobar que el componente se entregó a esa empresa. Horas desconocidas se registran como `null`. |
| `GET /portal/reportes/{reporteId}` | B | ID propio → detalle y estado visible para cliente. | La proyección excluye notas internas de evaluación. |
| `GET /posventa/reportes` | B | Empresa autorizada, componente, estado, fuente y paginación → bandeja cronológica. | Distinguir entre origen cliente e interno. |
| `POST /posventa/reportes` | B | Multipart con fuente, fecha, observación, horas y vínculos o evidencias disponibles → reporte interno. Requiere `Idempotency-Key`. | Señalar pendiente de vinculación si faltan las referencias. Conservar el origen. |
| `GET /posventa/reportes/{reporteId}` | B | Reporte autorizado → dato original, evidencia, vínculo y estado. | Mantener separado el texto reportado de las conclusiones técnicas. |
| `PATCH /posventa/reportes/{reporteId}/vinculo` | B | Referencia resuelta, motivo y `versionEsperada` → vinculación. | Conservar historial del cambio y coherencia entre empresa, entrega y componente. |
| `GET /posventa/reportes/{reporteId}/evaluaciones` | B | Reporte autorizado → evaluaciones, responsables, fechas y recomendaciones vinculadas. | Mantener el historial de decisiones y sus motivos. |
| `POST /posventa/reportes/{reporteId}/evaluaciones` | B | Resultado (validado, observado, rechazado o aclaración), conclusión y recomendación opcional → evaluación. Admite `Idempotency-Key`. | Requiere especialista autorizado. Evidencia insuficiente permite dejar pendiente. La recomendación técnica validada deriva de una evaluación validada. |

## Sprint 5

Ejecutar pruebas integradas sobre las rutas de los cuatro sprints. A lidera aislamiento y publicación. B lidera entrega y trazabilidad. El [flujo XP](flujo-xp.md) define el intercambio de casos y la aceptación.

## Ejemplos de intercambio

Una cotización publicada puede devolver este objeto al portal. El importe y la fecha proceden de la versión publicada. Si aún no hay fecha validada, el detalle de pedido devuelve `fechaAprobada: null` y la interfaz muestra **Pendiente de confirmación**.

```json
{
  "data": {
    "id": "cotizacion-ejemplo",
    "codigo": "COT-2026-0426",
    "versionPublicada": 2,
    "moneda": "USD",
    "importeTotal": "4200.00",
    "fechaAprobada": "2026-12-14"
  }
}
```

Un intento de registrar un avance sobre el saldo disponible devuelve `409` y conserva los datos ingresados en la pantalla.

```json
{
  "type": "about:blank",
  "title": "Conflict",
  "status": 409,
  "detail": "La cantidad supera el saldo pendiente.",
  "code": "SALDO_INSUFICIENTE"
}
```
