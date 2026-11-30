# Contrato de API de SYCLOX

Las operaciones de este documento son especificaciones de implementación. Cada fila indica la ficha responsable en el [plan de A](plan-desarrollador-a.md) o el [plan de B](plan-desarrollador-b.md). Los cambios de estado y condiciones de negocio están en el [modelo de dominio](modelo-y-contratos.md).

## Convenciones de implementación

- **Ruta y reglas.** Anteponer `/api/v1` a las rutas relativas de las tablas. Implementar cada dominio en `src/app/api/v1/.../route.ts` con validación de HTTP y llamada al caso de uso de `src/modules/<modulo>`. Las páginas de servidor llaman al mismo caso de uso. Los endpoints `/api/auth/...` usan el contrato de la biblioteca. [Route Handlers de Next.js](https://nextjs.org/docs/app/getting-started/route-handlers), [Next.js como servidor para la interfaz](https://nextjs.org/docs/app/guides/backend-for-frontend).
- **Identidad.** Para las operaciones de dominio, comprobar sesión válida, permiso indicado y acceso al recurso. Los permisos los asigna B por operación. Las rutas de portal requieren actor cliente y usan su empresa activa. En rutas internas, un `empresaId` de filtro o entrada se verifica dentro del alcance del actor. Validar origen para escrituras con cookie, según la política del proveedor. Aplicar `Cache-Control: private, no-store` a las respuestas privadas y excluirlas de la caché PWA. [Autenticación en Next.js](https://nextjs.org/docs/app/guides/authentication).
- **Campos.** `Id` es una cadena opaca. Las pantallas pueden resolver un número de parte, orden o cotización a su ID con una consulta autorizada. `Fecha` tiene formato `YYYY-MM-DD`. `Instante` usa ISO 8601 en UTC. Guardar piezas como enteros y dinero, porcentajes y mediciones como cadenas decimales con punto en la API. `?` indica que un campo se puede omitir. `null` indica un valor desconocido o no asignado.
- **Éxito.** `200` o `201` con `{"data": ...}`. Una creación incluye `Location` si el registro dispone de una ruta GET propia. Los listados paginados devuelven `data` como arreglo y `meta: { pagina, limite, total }`. Agregar a `meta` los totales que indique la operación. Usar `pagina` desde 1 y `limite` desde 1 hasta 100, con valor inicial 25. Ordenar de manera estable antes de paginar. Validar filtros y rangos. `total` cuenta solo registros visibles y filtrados.
- **Errores.** Usar `application/problem+json` con `type`, `title`, `status`, `detail` y `code`. Si hay error por campo, añadir `errors: [{ campo, mensaje }]`. Manejar errores del proveedor de sesión según su formato. [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html).
- **Reintentos.** Cuando la tabla diga **clave**, exigir cabecera `Idempotency-Key`. Cuando diga **clave opcional**, aplicar la misma semántica si se recibe. Validar permiso y alcance en cada petición. La clave se vincula a actor, ámbito, método y recurso. Petición idéntica recupera estado, cuerpo y `Location` originales. Misma clave con datos o archivos distintos devuelve `409 CLAVE_REUTILIZADA`. Guardar la clave y el resultado en la misma escritura que el efecto de negocio.
- **Edición concurrente.** Las lecturas editables incluyen `version`. La mutación condiciona la escritura a `versionEsperada` y devuelve `409 VERSION_DESACTUALIZADA` si cambió. En cotizaciones se compara además el ID de la versión base. La [regla de orden y producción](modelo-y-contratos.md#orden-y-producción) explica cómo coordinar escrituras de saldo, calidad y entrega.
- **Adjuntos.** Usar multipart con `datos` como parte JSON y `archivos` repetible. Para vincular un archivo existente, enviar JSON con `archivoId` cuando la fila lo permita. El recurso confirma sus vínculos después de validar todo. En desarrollo usar PDF, PNG y JPEG para documentos y PNG o JPEG para fotografías. Límite de referencia de 10 MiB por archivo, 20 MiB por solicitud y hasta cinco archivos en solicitudes y reportes. Plano y certificado aceptan uno. Los límites pueden ajustarse en configuración al confirmar el uso real. Validar tamaño, tipo y contenido en servidor y guardar fuera de `public`.

| HTTP | Código y uso |
| --- | --- |
| `400` | `PETICION_INVALIDA` para JSON o multipart ilegible. |
| `401` | `SESION_REQUERIDA` para sesión ausente, revocada, vencida o cuenta inactiva. |
| `403` | `ACCESO_DENEGADO` si al actor autenticado le falta la capacidad de la operación. |
| `404` | `RECURSO_NO_DISPONIBLE` para recurso inexistente, ajeno al ámbito o no publicado cuando lo pide el portal. |
| `409` | Conflicto con el estado actual, la clave de envío, la versión o una restricción de negocio indicada en la fila. |
| `413` | `ARCHIVO_DEMASIADO_GRANDE` para tamaño individual o total excedido. |
| `415` | `FORMATO_NO_ADMITIDO` para tipo de petición o contenido de archivo inválido. |
| `422` | `DATOS_INVALIDOS` para validación de campos o clave requerida ausente. |

## Sprint 1

### Identidad y archivos

HU13 y HU02. `Sesion` contiene `usuario: { id, nombre }`, `ambito`, `empresa: { id, nombre } | null` y `permisos: string[]`. `Archivo` es el metadato autorizado `{ id, nombre, tipoMime, bytes }`. El endpoint de descarga verifica el vínculo y el permiso de lectura de su recurso. Para plano usar `catalogo.planos.leer` y para certificado `calidad.certificados.leer`. En una solicitud o reporte usar el permiso de lectura y su ámbito correspondiente.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `POST /api/auth/sign-in/email` | A1-01 | Cuenta habilitada | `email` y `password` → sesión por cookie y respuesta del proveedor. | Error genérico con credencial inválida o cuenta inactiva. |
| `POST /api/auth/sign-out` | A1-01 | Sesión activa | Cookie → cierre y retirada de la cookie por el proveedor. | La sesión anterior deja de autorizar peticiones. |
| `GET /sesion` | A1-01 | Sesión activa | Cookie → `200 Sesion`. | `401` tras cierre o vencimiento. La salida contiene solo los campos de `Sesion`. |
| `GET /archivos/{archivoId}` | A1-02 | Lectura del vínculo | ID → `200` binario con `Content-Type`, `Content-Disposition` de descarga y cabeceras privadas. | `404` para archivo ajeno. `403` si el recurso es del ámbito pero el actor carece del permiso de archivo. |

Las dos rutas de proveedor aplican si se ratifica Better Auth. Su handler va en `src/app/api/auth/[...all]/route.ts`. Registrar las rutas equivalentes si se adopta otra biblioteca. La recuperación de acceso tiene UI de referencia y se integra cuando se confirme el canal. [Better Auth y Next.js](https://better-auth.com/docs/integrations/next), [correo y contraseña en Better Auth](https://better-auth.com/docs/authentication/email-password).

### Catálogo

HU01 y HU02. `ComponenteEntrada` contiene `numeroParte`, `descripcion`, `materialId`, `dimensiones: [{ nombre, valor, unidad }]` y `procesoIds: Id[]`. `Componente` añade `id`, `version` y `planoVigente: Plano | null` según permiso. `Plano` contiene `revision` y `archivo: Archivo`. `ComponenteResumen` usa `id`, `numeroParte`, `descripcion`, `materialId` y `procesoIds`. `Antecedente` contiene `id`, `tipo` (`cotizacion` o `fabricacion`), `referencia` y `fecha`. El filtro y el formulario reciben las opciones autorizadas de materiales y procesos desde el servidor del catálogo.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /catalogo/componentes` | A1-03 | `catalogo.leer` | Query `q?`, `materialId?`, `procesoId?`, paginación → `200 ComponenteResumen[]` por número de parte e ID. | Buscar parte o descripción. Vacío si el filtro no coincide. |
| `GET /catalogo/componentes/{componenteId}` | A1-03 | `catalogo.leer` | ID → `200 Componente`. | Plano autorizado o `null`. |
| `GET /catalogo/componentes/{componenteId}/historial` | A1-03 | `catalogo.leer` | ID y paginación → `200 Antecedente[]` de fecha más reciente a más antigua. | Omitir referencias fuera del permiso que exige su origen. |
| `POST /catalogo/componentes` | B1-02 | `catalogo.crear` | JSON `ComponenteEntrada` → `201 Componente`. | `409 PARTE_DUPLICADA` en el ámbito confirmado. |
| `PATCH /catalogo/componentes/{componenteId}` | B1-02 | `catalogo.editar` | JSON con campos modificados de `ComponenteEntrada` y `versionEsperada` → `200 Componente`. | Al menos un cambio. Cualquier cambio permitido de número de parte vuelve a validar unicidad. |
| `PUT /catalogo/componentes/{componenteId}/plano-vigente` | B1-03 | `catalogo.planos.editar` | `revision` y `versionEsperada` con un adjunto multipart o `archivoId` por JSON → `200 { plano: Plano, version }`. | Carga válida activa una sola revisión vigente. Error de carga conserva la anterior. |

### Órdenes iniciales

HU04. `PedidoAceptado` contiene `id`, `empresaId`, `referencia`, `fechaAceptacion`, `versionCotizacionId: Id | null`, `fechaAprobada: Fecha | null` e `items` con `id`, `componenteId`, `cantidad` y `saldoParaOrden`. `Orden` contiene `id`, `numeroOrden`, `pedidoId`, `pedidoItemId`, `empresaId`, `componenteId`, `cantidad`, `saldo`, `fechaRequerida`, `prioridad` (`normal` o `alta`), `estado` y `version`. La vista del listado agrega etiqueta de cliente y de componente a partir de las referencias autorizadas.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /pedidos-aceptados` | B1-04 | `ordenes.crear` | Query `empresaId?`, `q?` y paginación → `200 PedidoAceptado[]` con saldo disponible, más recientes primero. | En S1 el pedido de prueba es persistente. S2 habilita el registro de aceptación. |
| `GET /ordenes` | A1-04 | `ordenes.leer` | Query `estado?`, `desde?` y `hasta?` inclusive por fecha requerida, `prioridad?` y paginación → `200 Orden[]`. | Ordenar por fecha requerida, prioridad alta primero si coincide fecha, e ID estable. |
| `POST /ordenes` | B1-05 | `ordenes.crear` | JSON `pedidoId`, `pedidoItemId?`, `componenteId`, `cantidad`, `fechaRequerida` y `prioridad?` → `201 Orden`. Clave opcional. | Resuelve ítem único si se omite el ID. `409 PEDIDO_NO_APTO` si no está aceptado o es incompatible. `409 SALDO_INSUFICIENTE` si excede el ítem. |
| `GET /ordenes/{ordenId}` | B1-05 | `ordenes.leer` | ID → `200 Orden` y `referenciaPedido`. | Comparte el saldo y el estado con el listado. |
| `PATCH /ordenes/{ordenId}` | B1-05 | `ordenes.editar` | JSON `cantidad?`, `fechaRequerida?`, `prioridad?` y `versionEsperada` → `200 Orden`. | Exigir algún cambio. `409 ESTADO_NO_PERMITE` fuera de estado pendiente. |

## Sprint 2

### Cálculo y versiones

HU03. El origen tiene `tipo`. Para `componente` enviar `componenteId` y `empresaId` autorizada. Para `solicitud` enviar `solicitudId`. El servidor obtiene la empresa de la solicitud y acepta `componenteId?` para vincular una parte ya identificada. Los antecedentes se eligen en catálogo y conservan su referencia.

- `DatosCalculo` contiene `cantidad` entera positiva, `moneda`, `margenPct`, `costos` y `supuestos: string[]`. Cada costo tiene `clase` (`material`, `proceso` u `otro`), `concepto`, `unidad`, `cantidadPorUnidad`, `costoUnitario: decimal | null`, `referencia?`, `vigenteHasta?` y `supuestoManual?`. Un supuesto manual usado para sustituir un costo conserva su justificación. Una línea de proceso puede representar horas por pieza y tarifa por hora.
- `Calculo` contiene `costoUnitario`, `precioUnitario` e `importeTotal` decimales o `null`, `moneda`, `cantidad`, `fechaCalculo`, `desglose` con la entrada y subtotal por línea, y `advertencias: [{ codigo, mensaje, bloqueaAprobacion }]`. Aplicar la [regla de cálculo](modelo-y-contratos.md#cotización-y-pedido).
- `Version` contiene `id`, `cotizacionId`, `numero`, `estado`, `fechaPropuesta: Fecha | null`, entradas de `DatosCalculo`, salida `Calculo` y `creadaEn`. `Cotizacion` contiene `id`, `codigo`, `empresaId`, `origen`, `referenciaEmite: string | null`, `estado` de la versión actual, `versionActualId` y `versionPublicadaId: Id | null`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /cotizaciones` | A2-02 | `cotizaciones.leer` o `cotizaciones.revisar` | Query `estado?`, `solicitudId?`, `componenteId?`, paginación → `200 Cotizacion[]` más recientes primero. | Permiso de revisión permite consultar versiones pendientes en su ámbito. |
| `POST /cotizaciones/calcular` | A2-01 | `cotizaciones.editar` | JSON `{ origen, datos: DatosCalculo }` → `200 Calculo`. | Datos faltantes o vencidos generan advertencias. Entrada numérica inválida devuelve `422`. |
| `POST /cotizaciones` | A2-02 | `cotizaciones.editar` | JSON `{ origen, datos: DatosCalculo, fechaPropuesta, referenciaEmite? }` → `201 { cotizacion, version }`. Clave opcional. | Recalcular y persistir primera versión con estado `borrador`. |
| `GET /cotizaciones/{cotizacionId}` | A2-02 | `cotizaciones.leer` o `cotizaciones.revisar` | ID → `200 Cotizacion` con `versiones` resumidas por ID, número, estado y fecha. | Limitar lectura por alcance y permiso. |
| `GET /cotizaciones/{cotizacionId}/versiones/{versionId}` | A2-02 | `cotizaciones.leer` o `cotizaciones.revisar` | IDs relacionados → `200 Version`. | Devuelve la versión exacta. ID de otra cotización devuelve `404`. |
| `POST /cotizaciones/{cotizacionId}/versiones` | A2-02 | `cotizaciones.editar` | JSON `{ versionBaseId, datos: DatosCalculo, fechaPropuesta }` → `201 Version`. Clave opcional. | `409 VERSION_DESACTUALIZADA` si la base quedó atrás. |
| `POST /cotizaciones/{cotizacionId}/versiones/{versionId}/envios-a-revision` | A2-03 | `cotizaciones.enviar_revision` | IDs → `201 { versionId, estado, enviadoEn }`. Clave opcional. | Borrador vigente pasa a `pendiente_revision`. Otro estado devuelve `409 ESTADO_NO_PERMITE`. |

### Decisión publicación y pedido

HU11 y continuidad de HU04. `Decision` contiene `id`, `versionId`, `resultado`, `estado` resultante, `fechaConfirmada: Fecha | null`, `motivo: string | null`, `autorId` y `decididaEn`. `CotizacionPublica` contiene `id` de cotización, `codigo`, `versionPublicada` (número), `importeTotal`, `moneda` y `fechaAprobada`. `Publicacion` contiene `id`, `cotizacionId`, `versionId`, `activa`, `publicadaEn` y `vista: CotizacionPublica`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `POST /cotizaciones/{cotizacionId}/versiones/{versionId}/decisiones` | B2-01 | `cotizaciones.decidir` | JSON `{ resultado, fechaConfirmada?, motivo? }` → `201 Decision`. Clave opcional. | `aprobar` exige fecha de la versión e importe elegible. `observar` o `rechazar` exige motivo. Una decisión incompatible devuelve `409 APROBACION_BLOQUEADA` o `409 ESTADO_NO_PERMITE`. |
| `GET /cotizaciones/{cotizacionId}/versiones/{versionId}/vista-publicacion` | B2-02 | `cotizaciones.publicar` | IDs → `200 { elegible, motivos: string[], vista: CotizacionPublica o null }`. | Solo incluir campos publicables. Mostrar el motivo si aún no es elegible. |
| `POST /cotizaciones/{cotizacionId}/versiones/{versionId}/publicaciones` | B2-02 | `cotizaciones.publicar` | IDs → `201 Publicacion`. Clave opcional. | `409 PUBLICACION_NO_PERMITIDA` sin aprobación vigente. La escritura deja una sola publicación activa por cotización. |
| `POST /pedidos-aceptados` | B2-03 | `pedidos.registrar` | JSON `{ empresaId, referencia, fechaAceptacion, versionCotizacionId?, items: [{ componenteId, cantidad }] }` → `201 PedidoAceptado`. Clave opcional. | Registrar aceptación verificada. `409 PEDIDO_NO_APTO` si la fuente no corresponde. `409 REFERENCIA_DUPLICADA` en la misma empresa. |

La versión publicada y la aceptación comercial son registros distintos. El cliente recibe únicamente la publicación activa. Para seguir el ciclo completo, reutilizar la publicación de prueba al preparar la aceptación y orden del mismo cliente. [Cotización y pedido](modelo-y-contratos.md#cotización-y-pedido).

## Sprint 3

### Planeamiento y ejecución

HU05 y HU06. `Operacion` contiene `id`, `ordenId`, `secuencia` entera positiva, `procesoId`, `maquinaId`, `operarioId`, `fecha`, `turnoId: Id | null`, `inicio: Instante | null`, `fin: Instante | null`, `cantidadObjetivo` y `saldo`. Indicar fecha con turno, intervalo u ocupación de día si se desconoce el horario. `Programacion` devuelve `ordenId`, `prioridad`, `fechaPrevista: Fecha | null`, `operaciones: Operacion[]` y `version` de orden para la escritura. `Asignacion` añade el `numeroOrden` y nombre de la operación para planta.

`Avance` contiene `id`, `operacionId`, `maquinaId`, `operarioId`, `cantidad` original, `duracionMin` original, `fechaEjecucion` como `Instante`, `cantidadEfectiva`, `duracionMinEfectiva` y `version`. `AjusteAvance` contiene `id`, `avanceId`, valores anteriores y aplicados de cantidad o duración, `motivo`, `autorId` y `creadoEn`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /ordenes/{ordenId}/programacion` | A3-01 | `produccion.programacion.leer` | ID → `200 Programacion`. | Operaciones por secuencia. Vacío al iniciar. |
| `PUT /ordenes/{ordenId}/programacion` | A3-01 | `produccion.programar` | JSON `{ operaciones, prioridad, fechaPrevista, versionEsperada, confirmarConflicto?, motivo? }` → `200 Programacion`. Cada operación envía `id?`, `secuencia`, `procesoId`, `maquinaId`, `operarioId`, `fecha`, `turnoId?`, `inicio?` y `fin?`. | `409 CONFLICTO_PROGRAMACION` con advertencias visibles. Para confirmar un solape exigir `produccion.programar.conflicto` y motivo. |
| `GET /planta/asignaciones` | A3-02 | `produccion.asignaciones.leer` | Query `fecha?`, `turnoId?` y paginación → `200 Asignacion[]` del operario de sesión. | Aplicar el filtro sobre las operaciones asignadas al actor. |
| `GET /operaciones/{operacionId}/avances` | A3-02 | `produccion.avances.leer` | ID y paginación → `200 Avance[]` en orden cronológico. `meta` agrega `cantidadObjetivo` y `saldo`. | Permitir asignación propia o ámbito de supervisión ratificado. |
| `POST /operaciones/{operacionId}/avances` | A3-02 | `produccion.avances.crear` | JSON `{ maquinaId, cantidad, duracionMin, fechaEjecucion }` → `201 { avance: Avance, saldoOperacion, orden: Orden }`. Clave. | Cantidad y minutos positivos. `409 SALDO_INSUFICIENTE` al superar el saldo. Validar estado y asignación. |
| `POST /avances/{avanceId}/ajustes` | A3-02 | `produccion.avances.ajustar` | JSON `{ cantidad?, duracionMin?, motivo, versionEsperada }` → `201 { ajuste: AjusteAvance, avance: Avance, saldoOperacion, orden: Orden }`. Clave. | Al menos un cambio. Recalcular sin perder el original ni sobrepasar el saldo. |
| `GET /operacion/resumen` | A3-03 | `produccion.resumen.leer` | Query `fecha?`, `turnoId?` → `200 { totalesPorEstado, etapas, ordenesPrioritarias, eventos }`. | Indicadores sin origen se muestran vacíos. La orden usa el mismo estado y saldo del listado. |

En la programación, un conflicto confirmado conserva el motivo. Tras el primer avance, devolver `409 PROGRAMACION_CON_HISTORIAL` si el cambio elimina operaciones con historial o cambia la operación que determina el saldo final. En avances, comprobar saldo por operación y actualizar el agregado de orden. [Orden y producción](modelo-y-contratos.md#orden-y-producción).

### Calidad trazabilidad y entrega

HU07. `Inspeccion` contiene `id`, `ordenId: Id | null`, `componenteId`, `fecha`, `responsableId`, `observacion`, `resultado` y `resultadoEfectivo` (`conforme`, `observada` o `no_conforme`), `certificadoEstado` (`pendiente` o `disponible`), `certificado: Archivo | null` y `version`. `Evento` contiene `id`, `tipo`, `ocurridoEn`, `referencia`, `recursoId` y `estado` cuando aplica. `Entrega` contiene `id`, `pedidoId`, `ordenId`, `empresaId`, `componenteId`, `fechaEntrega`, `referencia` e `identificacion: { tipo, codigo }`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /calidad/inspecciones` | B3-01 | `calidad.inspecciones.leer` | Query `ordenId?`, `componenteId?`, `resultado?` y paginación → `200 Inspeccion[]`. | Filtrar por resultado efectivo y proteger certificados. |
| `POST /calidad/inspecciones` | B3-01 | `calidad.inspecciones.crear` | JSON `{ ordenId?, componenteId?, fecha, resultado, observacion }` → `201 Inspeccion`. Clave opcional. | Requerir orden o componente. Si llegan ambos, validar relación. Certificado inicial pendiente. |
| `GET /calidad/inspecciones/{inspeccionId}` | B3-01 | `calidad.inspecciones.leer` | ID → `200 Inspeccion`. | La ausencia de permiso de archivo devuelve certificado `null` en la proyección. |
| `PUT /calidad/inspecciones/{inspeccionId}/certificado` | B3-01 | `calidad.certificados.editar` | `versionEsperada` con un adjunto multipart o `archivoId` por JSON → `200 Inspeccion`. | Actualizar a disponible tras confirmar el vínculo. |
| `POST /calidad/inspecciones/{inspeccionId}/regularizaciones` | B3-01 | `calidad.regularizar` | JSON `{ resultado, motivo, evidenciaId?, versionEsperada }` → `201 { regularizacionId, inspeccion: Inspeccion }`. Clave opcional. | Conservar resultado original. Solo la resolución conforme cierra el bloqueo de esa inspección. |
| `GET /trazabilidad` | B3-02 | `trazabilidad.leer` | Query exactamente uno entre `ordenId` y `componenteId`, más paginación → `200 Evento[]` por fecha ascendente e ID. | Filtrar cada evento por el permiso de lectura de su origen. |
| `POST /ordenes/{ordenId}/entregas` | B3-02 | `ordenes.entregar` | JSON `{ fechaEntrega, referencia, identificacion: { tipo, codigo } }` → `201 { entrega: Entrega, orden: Orden }`. `tipo` es `pieza`, `lote` o `item`. Clave opcional. | `409 CALIDAD_BLOQUEA_ENTREGA` con no conformidad abierta. Comprobar saldo, condición de calidad y entrega previa en la misma transacción. |

### Materiales

HU08. `Consumo` contiene `id`, `ordenId`, `materialId`, `unidad`, `cantidad` original, `cantidadEfectiva`, `fecha`, `responsableId` y `version`. `TotalConsumo` contiene `materialId`, `unidad`, `registrado` y `previsto: decimal | null`. `AjusteConsumo` registra `id`, `consumoId`, valor anterior y aplicado, `motivo`, `autorId` y `creadoEn`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /ordenes/{ordenId}/consumos` | B3-03 | `materiales.consumos.leer` | ID y paginación → `200 Consumo[]` con `meta.totales: TotalConsumo[]` de toda la orden. | Agrupar por material y unidad, incluso si los movimientos se paginan. |
| `POST /ordenes/{ordenId}/consumos` | B3-03 | `materiales.consumos.crear` | JSON `{ materialId, unidad, cantidad, fecha }` → `201 Consumo`. Clave. | Cantidad decimal positiva y unidad admitida. `409 ESTADO_NO_PERMITE` en orden cerrada. |
| `POST /consumos/{consumoId}/ajustes` | B3-03 | `materiales.consumos.ajustar` | JSON `{ cantidad, motivo, versionEsperada }` → `201 { ajuste: AjusteConsumo, consumo: Consumo }`. Clave. | Aceptar cero como anulación auditada. Conservar cantidad original y ajustar totales. |

## Sprint 4

### Solicitudes y seguimiento

HU14 y HU15. `SolicitudResumen` contiene `id`, `codigo`, `descripcion`, `cantidad`, `estado` y `creadaEn`. `Solicitud` agrega `contacto: { nombre?, email?, telefono? } | null`, `referencia: string | null` y `adjuntos: Archivo[]`. La salida interna autoriza además `empresaId` y nombre de empresa. Los estados se derivan de la solicitud, el borrador y la publicación. [Portal y posventa](modelo-y-contratos.md#portal-y-posventa).

`PedidoPublico` contiene `id`, `referencia`, `estado` y `fechaAprobada: Fecha | null`. Su detalle añade `entregas: [{ id, componenteId, numeroParte, referencia }]` para que el cliente pueda iniciar un reporte sobre lo recibido. La cotización cliente usa `CotizacionPublica` de [decisión y publicación](#decisión-publicación-y-pedido).

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /portal/solicitudes` | A4-01 | `portal.solicitudes.leer` | Query `estado?` y paginación → `200 SolicitudResumen[]` más recientes primero. | Aplicar empresa de sesión y luego filtros. |
| `POST /portal/solicitudes` | A4-01 | `portal.solicitudes.crear` | Multipart `datos: { descripcion, cantidad, contacto?, referencia? }` y adjuntos opcionales → `201 Solicitud`. Clave. | Cantidad entera positiva y contacto o referencia. Estado recibido y registro visible en Comercial. |
| `GET /portal/solicitudes/{solicitudId}` | A4-01 | `portal.solicitudes.leer` | ID → `200 Solicitud`. | `404` para ID de otra empresa. |
| `GET /comercial/solicitudes` | A4-01 | `comercial.solicitudes.leer` | Query `estado?`, `empresaId?` y paginación → `200 SolicitudResumen[]` con empresa autorizada. | Usa los mismos registros que el portal. |
| `GET /comercial/solicitudes/{solicitudId}` | A4-01 | `comercial.solicitudes.leer` | ID → `200 Solicitud` con empresa autorizada. | El ID se usa al iniciar la cotización. |
| `GET /portal/cotizaciones` | A4-02 | `portal.cotizaciones.leer` | Paginación → `200 CotizacionPublica[]` por publicación activa más reciente. | Excluir aprobadas sin publicación y las de otra empresa. |
| `GET /portal/cotizaciones/{cotizacionId}` | A4-02 | `portal.cotizaciones.leer` | ID → `200 CotizacionPublica` obtenido de la publicación activa. | `404` si no hay publicación propia. Proyectar solo los campos previstos. |
| `GET /portal/pedidos` | A4-02 | `portal.pedidos.leer` | Query `estado?` y paginación → `200 PedidoPublico[]` por fecha de aceptación descendente. | Mostrar solo estados generales permitidos. |
| `GET /portal/pedidos/{pedidoId}` | A4-02 | `portal.pedidos.leer` | ID → `200 PedidoPublico` con entregas propias. | `fechaAprobada: null` si falta aprobación. Responder `404` para pedido ajeno. |

La portada del portal usa estas consultas directamente en el servidor. Los adjuntos confirmados se abren con el endpoint de archivos de S1. Para evitar exponer datos comerciales internos, materializar la proyección pública antes de devolver JSON o propiedades a un componente de cliente.

### Reportes y evaluación

HU09, HU10 y HU12. `Reporte` contiene `id`, `codigo`, `tipo`, `fuente` (`cliente` o `interna`), `canal` (`portal` o `interno`), referencias opcionales de empresa, pedido, componente y entrega, `fechaReporte`, `horasUso: decimal | null`, `valoracion: numero | null`, `observacion`, `adjuntos`, `estadoVinculo` (`pendiente` o `vinculado`), `estado` y `version`.

`ReportePublico` proyecta `id`, `codigo`, `tipo`, `fechaReporte`, `estado`, referencia de componente o pedido, `valoracion`, `observacion`, `horasUso` y adjuntos propios. `Evaluacion` registra `id`, `reporteId`, `resultado`, `conclusion`, `especialistaId`, `evaluadaEn`, `versionRevisada` y recomendación vinculada si existe. La evaluación no transforma el texto reportado. [Portal y posventa](modelo-y-contratos.md#portal-y-posventa).

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /portal/reportes` | B4-02 | `portal.reportes.leer` | Query `estado?` y paginación → `200 ReportePublico[]` del canal portal de la empresa. | Filtrar después de delimitar la empresa. |
| `POST /portal/reportes` | B4-02 | `portal.reportes.crear` | Multipart `datos: { entregaId?, pedidoId?, componenteId?, tipo, valoracion?, observacion?, horasUso? }` y fotos opcionales para incidencia → `201 ReportePublico`. Clave. | Resolver una entrega propia. `encuesta` exige entero 1–5. `incidencia` exige observación. `horasUso` ausente o `null` queda desconocido. |
| `GET /portal/reportes/{reporteId}` | B4-02 | `portal.reportes.leer` | ID → `200 ReportePublico`. | Excluir notas internas y devolver `404` para reporte ajeno o de canal interno. |
| `GET /posventa/reportes` | B4-01 | `posventa.reportes.leer` | Query `empresaId?`, `componenteId?`, `estado?`, `fuente?` y paginación → `200 Reporte[]` por fecha descendente. | Conservar y distinguir fuente y condición del vínculo. |
| `POST /posventa/reportes` | B4-01 | `posventa.reportes.crear` | Multipart `datos: { fuente, fechaReporte, observacion, horasUso?, entregaId?, empresaId?, pedidoId?, componenteId? }` y evidencia opcional → `201 Reporte`. Clave. | Fijar canal interno. Si falta identificar la entrega, conservar los datos disponibles con vínculo pendiente. |
| `GET /posventa/reportes/{reporteId}` | B4-01 | `posventa.reportes.leer` | ID → `200 Reporte`. | Conservar fuente, texto recibido y enlaces a evidencia autorizada. |
| `PATCH /posventa/reportes/{reporteId}/vinculo` | B4-01 | `posventa.reportes.vincular` | JSON `{ entregaId, motivo, versionEsperada }` → `200 Reporte`. | `409 VINCULO_INCOMPATIBLE` si contradice la empresa, pedido o componente ya confirmado. |
| `GET /posventa/reportes/{reporteId}/evaluaciones` | B4-03 | `posventa.evaluaciones.leer` | ID y paginación → `200 Evaluacion[]` de más reciente a más antigua. | Conservar decisiones anteriores y recomendación vinculada. |
| `POST /posventa/reportes/{reporteId}/evaluaciones` | B4-03 | `posventa.evaluaciones.crear` | JSON `{ resultado, conclusion, recomendacion?, versionEsperada }` → `201 { evaluacion: Evaluacion, estadoReporte, version }`. Clave opcional. | `validado`, `observado` o `rechazado` cambia estado. `aclaracion` deja pendiente y agrega historial. Solo una evaluación validada admite recomendación validada. |

Para el reporte cliente, indicar `entregaId` o `pedidoId` con componente cuando resulte necesario identificar una única entrega. Si falta resolver la entrega con esos datos, devolver `422`. Usar `404` cuando el recurso esté fuera del ámbito. La fecha del reporte cliente la asigna el servidor al recibirlo. Para el registro interno, el servidor asigna `tipo: seguimiento` al crear el reporte de ese canal.

## Sprint 5

`A5-01` y `B5-01` prueban las rutas de los cuatro sprints con los mismos registros de principio a fin. A verifica acceso, aislamiento, proyección pública y caché. B verifica integridad de pedido, orden, saldo, calidad, entrega y evaluación. [Datos de prueba](modelo-y-contratos.md#datos-de-prueba-compartidos).

## Ejemplos de intercambio

Crear una orden desde el ítem de un pedido apto. Si la interfaz envía `Idempotency-Key`, conservar la misma clave desde el primer intento hasta su confirmación.

```json
{
  "pedidoId": "ped-demo-a1",
  "pedidoItemId": "item-demo-a1",
  "componenteId": "cmp-demo-1",
  "cantidad": 50,
  "fechaRequerida": "2026-12-14",
  "prioridad": "normal"
}
```

Consultar la cotización publicada del cliente. El importe y la fecha proceden de la versión publicada.

```json
{
  "data": {
    "id": "cotizacion-demo-a1",
    "codigo": "COT-DEMO-A1",
    "versionPublicada": 2,
    "importeTotal": "5263.20",
    "moneda": "USD",
    "fechaAprobada": "2026-12-14"
  }
}
```

Registrar un avance superior al saldo devuelve `409`. El formulario conserva los valores ingresados para corregir.

```json
{
  "type": "about:blank",
  "title": "Conflicto",
  "status": 409,
  "detail": "La cantidad supera el saldo pendiente.",
  "code": "SALDO_INSUFICIENTE"
}
```
