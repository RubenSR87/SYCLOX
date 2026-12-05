# Contrato de API de SYCLOX

Las operaciones de este documento son especificaciones de implementación. B es dueño de los handlers. A conecta las pantallas según el [plan de A](plan-desarrollador-a.md). Las fichas de backend están en el [plan de B](plan-desarrollador-b.md). Las filas marcadas como posteriores conservan su especificación sin ficha del MVP. Los cambios de estado y condiciones de negocio están en el [modelo de dominio](modelo-y-contratos.md).

## Convenciones de implementación

- `POST /api/v1/comercial/solicitudes` recibe JSON con `empresaId`, `descripcion`, `cantidad` y referencia o contacto, con clave de idempotencia. Requiere `comercial.solicitudes.crear` y alcance de empresa. Persiste el mismo recurso que el portal y devuelve `201` con `Location`.
- `GET /api/v1/identidad/usuarios` requiere `identidad.usuarios.leer`. `PATCH` requiere además `identidad.roles.administrar` y recibe `usuarioId`, `roles` adicionales, `version` y `motivo`. Verifica origen, roles delegables y alcance, audita la escritura y devuelve `409` si la versión quedó obsoleta. No proyecta contraseñas ni modifica el rol base.

**Acceso por función.** El listado y el detalle general de órdenes mantienen `ordenes.leer`. Las páginas de Calidad, Materiales y Recepción usan su capacidad sectorial para consultar una proyección en la empresa autorizada. `GET /planta/asignaciones` requiere `produccion.asignaciones.leer` y devuelve opcionalmente `planoArchivoId`. `GET /archivos/{archivoId}?operacionId=...` requiere `catalogo.planos.asignados.leer`, asignación propia, orden en alcance, vínculo confirmado y plano vigente. La descarga general mantiene su contrato. El agregado SSR de avances admite `ordenes.asignadas.leer` junto con `produccion.avances.leer` y filtra operaciones por asignación cuando el actor carece de facultad de supervisión. Programar exige, además, que el operario seleccionado pueda ejecutar en la empresa.

La API responde `401` por sesión inválida, `403` por capacidad ausente o escritura sobre una asignación de otra persona dentro del ámbito y `404` por recurso ajeno o plano ajeno a la asignación. Las reglas de saldo, conflicto y versión mantienen `409`. La página `/produccion/recepciones` requiere `produccion.recepciones.leer`. Ver la [matriz](roles-y-permisos.md) y el [handoff](handoff-desarrollador-a.md).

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

## Base operativa y contratos de catálogo posteriores

### Identidad y archivos

HU16 para acceso interno. HU13 y HU02 conservan sus alcances posteriores o condicionales. `Sesion` contiene `usuario: { id, nombre }`, `ambito`, `empresa: { id, nombre } | null` y `permisos: string[]`. `Archivo` es el metadato autorizado `{ id, nombre, tipoMime, bytes }`. El endpoint de descarga verifica el vínculo y el permiso de lectura de su recurso. Para plano usar `catalogo.planos.leer` y para certificado `calidad.certificados.leer`. En una solicitud o reporte usar el permiso de lectura y su ámbito correspondiente.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `POST /api/auth/sign-in/email` | B1-01 | Cuenta habilitada | `email` y `password` → cookie y `200 { user, session: Sesion }`. | Error genérico con credencial inválida o cuenta inactiva. |
| `POST /api/auth/sign-out` | B1-01 | Cookie si existe | Cookie → revocación y retirada de la cookie, `200 { ok: true }`. | La sesión anterior deja de autorizar peticiones. |
| `GET /sesion` | B1-01 | Sesión activa | Cookie → `200 Sesion`. | `401` tras cierre o vencimiento. Incluye solo los campos de `Sesion` y usa `private, no-store`. Sesión revocada o cuenta inactiva devuelve 401. |
| `GET /archivos/{archivoId}` | B3-01 para evidencia de HU07 | Lectura del vínculo | ID → `200` binario con `Content-Type`, `Content-Disposition` de descarga y cabeceras privadas. | `404` para archivo ajeno. `403` si el recurso es del ámbito pero el actor carece del permiso de archivo. |

El servicio de identidad actual implementa las rutas de autenticación en `src/app/api/auth/[...all]/route.ts`. La recuperación registra la solicitud localmente y el canal de entrega espera confirmación. Consultar el [contrato TypeScript y la configuración de B1-01](b1-01-identidad.md).

### Catálogo

HU01 y HU02. `ComponenteEntrada` contiene `numeroParte`, `descripcion`, `materialId`, `dimensiones: [{ nombre, valor, unidad }]` y `procesoIds: Id[]`. `Componente` añade `id`, `version` y `planoVigente: Plano | null` según permiso. `Plano` contiene `revision` y `archivo: Archivo`. `ComponenteResumen` usa `id`, `numeroParte`, `descripcion`, `materialId` y `procesoIds`. `Antecedente` contiene `id`, `tipo` (`cotizacion` o `fabricacion`), `referencia` y `fecha`. El filtro y el formulario reciben las opciones autorizadas de materiales y procesos desde el servidor del catálogo.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /catalogo/componentes` | posterior | `catalogo.leer` | Query `q?`, `materialId?`, `procesoId?`, paginación → `200 ComponenteResumen[]` por número de parte e ID. | Buscar parte o descripción. Vacío si el filtro no coincide. |
| `GET /catalogo/componentes/{componenteId}` | posterior | `catalogo.leer` | ID → `200 Componente`. | Plano autorizado o `null`. |
| `GET /catalogo/componentes/{componenteId}/historial` | posterior | `catalogo.leer` | ID y paginación → `200 Antecedente[]` de fecha más reciente a más antigua. | Omitir referencias fuera del permiso que exige su origen. |
| `POST /catalogo/componentes` | posterior | `catalogo.crear` | JSON `ComponenteEntrada` → `201 Componente`. | `409 PARTE_DUPLICADA` en el ámbito confirmado. |
| `PATCH /catalogo/componentes/{componenteId}` | posterior | `catalogo.editar` | JSON con campos modificados de `ComponenteEntrada` y `versionEsperada` → `200 Componente`. | Al menos un cambio. Cualquier cambio permitido de número de parte vuelve a validar unicidad. |
| `PUT /catalogo/componentes/{componenteId}/plano-vigente` | posterior | `catalogo.planos.editar` | `revision` y `versionEsperada` con un adjunto multipart o `archivoId` por JSON → `200 { plano: Plano, version }`. | Carga válida activa una sola revisión vigente. Error de carga conserva la anterior. |

### Órdenes iniciales

HU04. `PedidoAceptado` contiene `id`, `empresaId`, `referencia`, `fechaAceptacion`, `versionCotizacionId: Id | null`, `fechaAprobada: Fecha | null` e `items` con `id`, `componenteId`, `cantidad` y `saldoParaOrden`. `Orden` contiene `id`, `numeroOrden`, `pedidoId`, `pedidoItemId`, `empresaId`, `componenteId`, `cantidad`, `saldo`, `fechaRequerida`, `prioridad` (`normal` o `alta`), `estado` y `version`. La vista del listado agrega etiqueta de cliente y de componente a partir de las referencias autorizadas.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /pedidos-aceptados` | B1-02 | `ordenes.crear` | Query `empresaId?`, `q?` y paginación → `200 PedidoAceptado[]` con ítems de saldo positivo, más recientes primero. Excluir referencias no aceptadas y fuera de ámbito antes de paginar. | En S1 el pedido de prueba es persistente. S2 habilita el registro de aceptación. |
| `GET /ordenes` | B1-02 | `ordenes.leer` | Query `estado?`, `desde?` y `hasta?` inclusive por fecha requerida, `prioridad?` y paginación → `200 Orden[]`. | Ordenar por fecha requerida, prioridad alta primero si coincide fecha, e ID estable. |
| `POST /ordenes` | B1-02 | `ordenes.crear` | JSON `pedidoId`, `pedidoItemId?`, `componenteId`, `cantidad`, `fechaRequerida` y `prioridad?` → `201 Orden`. Clave. | Resuelve ítem único si se omite el ID. `409 PEDIDO_NO_APTO` si no está aceptado o es incompatible. `409 SALDO_INSUFICIENTE` si excede el ítem. |
| `GET /ordenes/{ordenId}` | B1-02 | `ordenes.leer` | ID → `200 Orden` y `referenciaPedido`. | Comparte el saldo y el estado con el listado. |
| `PATCH /ordenes/{ordenId}` | B1-02 | `ordenes.editar` | JSON `cantidad?`, `fechaRequerida?`, `prioridad?` y `versionEsperada` → `200 Orden`. | Exigir algún cambio. `409 ESTADO_NO_PERMITE` fuera de estado pendiente. |

## Comercial de fase posterior

### Cálculo y versiones

HU03. El origen tiene `tipo`. Para `componente` enviar `componenteId` y `empresaId` autorizada. Para `solicitud` enviar `solicitudId`. El servidor obtiene la empresa de la solicitud y acepta `componenteId?` para vincular una parte ya identificada. Los antecedentes se eligen en catálogo y conservan su referencia.

- `DatosCalculo` contiene `cantidad` entera positiva, `moneda`, `margenPct`, `costos` y `supuestos: string[]`. Cada costo tiene `clase` (`material`, `proceso` u `otro`), `concepto`, `unidad`, `cantidadPorUnidad`, `costoUnitario: decimal | null`, `referencia?`, `vigenteHasta?` y `supuestoManual?`. Un supuesto manual usado para sustituir un costo conserva su justificación. Una línea de proceso puede representar horas por pieza y tarifa por hora.
- `Calculo` contiene `costoUnitario`, `precioUnitario` e `importeTotal` decimales o `null`, `moneda`, `cantidad`, `fechaCalculo`, `desglose` con la entrada y subtotal por línea, y `advertencias: [{ codigo, mensaje, bloqueaAprobacion }]`. Aplicar la [regla de cálculo](modelo-y-contratos.md#cotización-y-pedido).
- `Version` contiene `id`, `cotizacionId`, `numero`, `estado`, `fechaPropuesta: Fecha | null`, entradas de `DatosCalculo`, salida `Calculo` y `creadaEn`. `Cotizacion` contiene `id`, `codigo`, `empresaId`, `origen`, `referenciaEmite: string | null`, `estado` de la versión actual, `versionActualId` y `versionPublicadaId: Id | null`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /cotizaciones` | posterior | `cotizaciones.leer` o `cotizaciones.revisar` | Query `estado?`, `solicitudId?`, `componenteId?`, paginación → `200 Cotizacion[]` más recientes primero. | Permiso de revisión permite consultar versiones pendientes en su ámbito. |
| `POST /cotizaciones/calcular` | posterior | `cotizaciones.editar` | JSON `{ origen, datos: DatosCalculo }` → `200 Calculo`. | Datos faltantes o vencidos generan advertencias. Entrada numérica inválida devuelve `422`. |
| `POST /cotizaciones` | posterior | `cotizaciones.editar` | JSON `{ origen, datos: DatosCalculo, fechaPropuesta, referenciaEmite? }` → `201 { cotizacion, version }`. Clave opcional. | Recalcular y persistir primera versión con estado `borrador`. |
| `GET /cotizaciones/{cotizacionId}` | posterior | `cotizaciones.leer` o `cotizaciones.revisar` | ID → `200 Cotizacion` con `versiones` resumidas por ID, número, estado y fecha. | Limitar lectura por alcance y permiso. |
| `GET /cotizaciones/{cotizacionId}/versiones/{versionId}` | posterior | `cotizaciones.leer` o `cotizaciones.revisar` | IDs relacionados → `200 Version`. | Devuelve la versión exacta. ID de otra cotización devuelve `404`. |
| `POST /cotizaciones/{cotizacionId}/versiones` | posterior | `cotizaciones.editar` | JSON `{ versionBaseId, datos: DatosCalculo, fechaPropuesta }` → `201 Version`. Clave opcional. | `409 VERSION_DESACTUALIZADA` si la base quedó atrás. |
| `POST /cotizaciones/{cotizacionId}/versiones/{versionId}/envios-a-revision` | posterior | `cotizaciones.enviar_revision` | IDs → `201 { versionId, estado, enviadoEn }`. Clave opcional. | Borrador vigente pasa a `pendiente_revision`. Otro estado devuelve `409 ESTADO_NO_PERMITE`. |

### Decisión publicación y pedido

HU11 y continuidad de HU04. `Decision` contiene `id`, `versionId`, `resultado`, `estado` resultante, `fechaConfirmada: Fecha | null`, `motivo: string | null`, `autorId` y `decididaEn`. `CotizacionPublica` contiene `id` de cotización, `codigo`, `versionPublicada` (número), `importeTotal`, `moneda` y `fechaAprobada`. `Publicacion` contiene `id`, `cotizacionId`, `versionId`, `activa`, `publicadaEn` y `vista: CotizacionPublica`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `POST /cotizaciones/{cotizacionId}/versiones/{versionId}/decisiones` | posterior | `cotizaciones.decidir` | JSON `{ resultado, fechaConfirmada?, motivo? }` → `201 Decision`. Clave opcional. | `aprobar` exige fecha de la versión e importe elegible. `observar` o `rechazar` exige motivo. Una decisión incompatible devuelve `409 APROBACION_BLOQUEADA` o `409 ESTADO_NO_PERMITE`. |
| `GET /cotizaciones/{cotizacionId}/versiones/{versionId}/vista-publicacion` | posterior | `cotizaciones.publicar` | IDs → `200 { elegible, motivos: string[], vista: CotizacionPublica o null }`. | Solo incluir campos publicables. Mostrar el motivo si aún no es elegible. |
| `POST /cotizaciones/{cotizacionId}/versiones/{versionId}/publicaciones` | posterior | `cotizaciones.publicar` | IDs → `201 Publicacion`. Clave opcional. | `409 PUBLICACION_NO_PERMITIDA` sin aprobación vigente. La escritura deja una sola publicación activa por cotización. |
| `POST /pedidos-aceptados` | posterior | `pedidos.registrar` | JSON `{ empresaId, referencia, fechaAceptacion, versionCotizacionId?, items: [{ componenteId, cantidad }] }` → `201 PedidoAceptado`. Clave opcional. | Registrar aceptación verificada. `409 PEDIDO_NO_APTO` si la fuente no corresponde. `409 REFERENCIA_DUPLICADA` en la misma empresa. |

La versión publicada y la aceptación comercial son registros distintos. El cliente recibe únicamente la publicación activa. Para seguir el ciclo completo, reutilizar la publicación de prueba al preparar la aceptación y orden del mismo cliente. [Cotización y pedido](modelo-y-contratos.md#cotización-y-pedido).

## Programación, ejecución, calidad y materiales

### Planeamiento y ejecución

HU05 y HU06. `Operacion` contiene `id`, `ordenId`, `secuencia` entera positiva, `procesoId`, `maquinaId`, `operarioId`, `fecha`, `turnoId: Id | null`, `inicio: Instante | null`, `fin: Instante | null`, `cantidadObjetivo` `saldo`, `estado`, `version` y `asignacionId`. Indicar fecha con turno, intervalo u ocupación de día si se desconoce el horario. `Programacion` devuelve `ordenId`, `prioridad`, `fechaPrevista: Fecha | null`, `operaciones: Operacion[]` y `version` de orden para la escritura. `Asignacion` contiene `id`, `operacionId`, `maquinaId`, `operarioId`, ventana y turno. La proyección para planta añade `numeroOrden` y nombre de la operación.

`Avance` contiene `id`, `operacionId`, `maquinaId`, `operarioId`, `cantidad` original, `duracionMin: decimal | null` histórica, `fechaEjecucion` como `Instante`, `cantidadEfectiva`, `duracionMinEfectiva: decimal | null` y `version`. `AjusteAvance` contiene `id`, `avanceId`, valores anteriores y aplicados de cantidad o duración, `motivo`, `autorId` y `creadoEn`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /ordenes/{ordenId}/programacion` | B2-01 | `produccion.programacion.leer` | ID → `200 Programacion`. | Operaciones por secuencia. Vacío al iniciar. |
| `PUT /ordenes/{ordenId}/programacion` | B2-01 | `produccion.programar` | JSON `{ operaciones, prioridad, fechaPrevista, versionEsperada, confirmarConflicto?, motivo? }` → `200 Programacion`. Cada operación envía `id?`, `secuencia`, `procesoId`, `maquinaId`, `operarioId`, `fecha`, `turnoId?`, `inicio?` y `fin?`. | `409 CONFLICTO_PROGRAMACION` con advertencias visibles. Bloquear solapes en el MVP. La excepción con permiso y motivo queda condicionada a ratificación. |
| `GET /planta/asignaciones` | B2-02 | `produccion.asignaciones.leer` | Query `fecha?`, `turnoId?` y paginación → `200 Asignacion[]` del operario de sesión. | Aplicar el filtro sobre las operaciones asignadas al actor. |
| `GET /operaciones/{operacionId}/avances` | B2-02 | `produccion.avances.leer` | ID y paginación → `200 Avance[]` en orden cronológico. `meta` agrega `cantidadObjetivo` y `saldo`. | Permitir asignación propia o ámbito de supervisión ratificado. |
| `POST /operaciones/{operacionId}/avances` | B2-02 | `produccion.avances.crear` | JSON `{ maquinaId, cantidad, fechaEjecucion, duracionMin? }` → `201 { avance: Avance, saldoOperacion, orden: Orden }`. Clave. | Cantidad positiva. Minutos positivos si se admiten para un histórico. `409 SALDO_INSUFICIENTE` al superar el saldo. Validar estado y asignación. |
| `POST /avances/{avanceId}/ajustes` | B2-02 | `produccion.avances.ajustar` | JSON `{ cantidad?, duracionMin?, motivo, versionEsperada }` → `201 { ajuste: AjusteAvance, avance: Avance, saldoOperacion, orden: Orden }`. Clave. | Al menos un cambio. En el MVP, ajustar antes del cierre; conservar original y validar saldos de pasos posteriores. |
| `GET /operacion/resumen` | B2-02 | `produccion.resumen.leer` | Query `fecha?`, `turnoId?` → `200 { totalesPorEstado, etapas, ordenesPrioritarias, eventos }`. | Indicadores sin origen se muestran vacíos. La orden usa el mismo estado y saldo del listado. |

Si se ratifica la excepción, registrar el motivo junto con la asignación. Desde el primer evento o avance, devolver `409 PROGRAMACION_CON_HISTORIAL` si el cambio elimina operaciones con historial o cambia la operación que determina el saldo final. En avances, comprobar saldo por operación y actualizar el agregado de orden. [Orden y producción](modelo-y-contratos.md#orden-y-producción).

### Calidad trazabilidad y entrega

HU07. `Inspeccion` contiene `id`, `ordenId: Id | null`, `componenteId`, `fecha`, `responsableId`, `observacion`, `resultado` y `resultadoEfectivo` (`conforme`, `observada` o `no_conforme`), `certificadoEstado` (`pendiente` o `disponible`), `certificado: Archivo | null` y `version`. `Evento` contiene `id`, `tipo`, `ocurridoEn`, `referencia`, `recursoId` y `estado` cuando aplica. `Entrega` contiene `id`, `pedidoId`, `ordenId`, `empresaId`, `componenteId`, `fechaEntrega`, `referencia` e `identificacion: { tipo, codigo }`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /calidad/inspecciones` | B3-01 | `calidad.inspecciones.leer` | Query `ordenId?`, `componenteId?`, `resultado?` y paginación → `200 Inspeccion[]`. | Filtrar por resultado efectivo y proteger certificados. |
| `POST /calidad/inspecciones` | B3-01 | `calidad.inspecciones.crear` | JSON `{ ordenId?, componenteId?, fecha, resultado, observacion, loteCodigo?, cantidadInspeccionada?, mediciones? }` → `201 Inspeccion`. Clave opcional. | Requerir orden o componente. Si llegan ambos, validar relación. Para inspección de orden, exigir cierre de su operación final. Certificado inicial pendiente. |
| `GET /calidad/inspecciones/{inspeccionId}` | B3-01 | `calidad.inspecciones.leer` | ID → `200 Inspeccion`. | La ausencia de permiso de archivo devuelve certificado `null` en la proyección. |
| `PUT /calidad/inspecciones/{inspeccionId}/certificado` | B3-01 | `calidad.certificados.editar` | `versionEsperada` con un adjunto multipart o `archivoId` por JSON → `200 Inspeccion`. | Actualizar a disponible tras confirmar el vínculo. |
| `POST /calidad/inspecciones/{inspeccionId}/regularizaciones` | B3-01 | `calidad.regularizar` | JSON `{ resultado, motivo, evidenciaId?, versionEsperada }` → `201 { regularizacionId, inspeccion: Inspeccion, versionOrden: number o null }`. Clave opcional. | Conservar resultado original. Solo la resolución conforme cierra el bloqueo de esa inspección. |
| `GET /trazabilidad` | B3-01 | `trazabilidad.leer` | Query exactamente uno entre `ordenId` y `componenteId`, más paginación → `200 Evento[]` por fecha ascendente e ID. | Filtrar cada evento por el permiso de lectura de su origen. |
| `POST /ordenes/{ordenId}/entregas` | posterior | `ordenes.entregar` | JSON `{ fechaEntrega, referencia, identificacion: { tipo, codigo } }` → `201 { entrega: Entrega, orden: Orden }`. `tipo` es `pieza`, `lote` o `item`. Clave opcional. | `409 CALIDAD_BLOQUEA_ENTREGA` con no conformidad abierta. Comprobar saldo, condición de calidad y entrega previa en la misma transacción. |

### Materiales

HU08. `Consumo` contiene `id`, `ordenId`, `materialId`, `unidad`, `cantidad` original, `cantidadEfectiva`, `fecha`, `responsableId` y `version`. `TotalConsumo` contiene `materialId`, `unidad`, `registrado` y `previsto: decimal | null`. `AjusteConsumo` registra `id`, `consumoId`, valor anterior y aplicado, `motivo`, `autorId` y `creadoEn`.

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /ordenes/{ordenId}/consumos` | B3-02 | `materiales.consumos.leer` | ID y paginación → `200 Consumo[]` con `meta.totales: TotalConsumo[]` de toda la orden. | Agrupar por material y unidad, incluso si los movimientos se paginan. |
| `POST /ordenes/{ordenId}/consumos` | B3-02 | `materiales.consumos.crear` | JSON `{ materialId, unidad, cantidad, fecha }` → `201 Consumo`. Clave. | Cantidad decimal positiva y unidad admitida. `409 ESTADO_NO_PERMITE` en orden cerrada. |
| `POST /consumos/{consumoId}/ajustes` | B3-02 | `materiales.consumos.ajustar` | JSON `{ cantidad, motivo, versionEsperada }` → `201 { ajuste: AjusteConsumo, consumo: Consumo }`. Clave. | Aceptar cero como anulación auditada. Conservar cantidad original y ajustar totales. |

## Portal y posventa de fase posterior

### Solicitudes y seguimiento

HU14 y HU15. `SolicitudResumen` contiene `id`, `codigo`, `descripcion`, `cantidad`, `estado` y `creadaEn`. `Solicitud` agrega `contacto: { nombre?, email?, telefono? } | null`, `referencia: string | null` y `adjuntos: Archivo[]`. La salida interna autoriza además `empresaId` y nombre de empresa. Los estados se derivan de la solicitud, el borrador y la publicación. [Portal y posventa](modelo-y-contratos.md#portal-y-posventa).

`PedidoPublico` contiene `id`, `referencia`, `estado` y `fechaAprobada: Fecha | null`. Su detalle añade `entregas: [{ id, componenteId, numeroParte, referencia }]` para que el cliente pueda iniciar un reporte sobre lo recibido. La cotización cliente usa `CotizacionPublica` de [decisión y publicación](#decisión-publicación-y-pedido).

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /portal/solicitudes` | posterior | `portal.solicitudes.leer` | Query `estado?` y paginación → `200 SolicitudResumen[]` más recientes primero. | Aplicar empresa de sesión y luego filtros. |
| `POST /portal/solicitudes` | posterior | `portal.solicitudes.crear` | Multipart `datos: { descripcion, cantidad, contacto?, referencia? }` y adjuntos opcionales → `201 Solicitud`. Clave. | Cantidad entera positiva y contacto o referencia. Estado recibido y registro visible en Comercial. |
| `GET /portal/solicitudes/{solicitudId}` | posterior | `portal.solicitudes.leer` | ID → `200 Solicitud`. | `404` para ID de otra empresa. |
| `GET /comercial/solicitudes` | posterior | `comercial.solicitudes.leer` | Query `estado?`, `empresaId?` y paginación → `200 SolicitudResumen[]` con empresa autorizada. | Usa los mismos registros que el portal. |
| `GET /comercial/solicitudes/{solicitudId}` | posterior | `comercial.solicitudes.leer` | ID → `200 Solicitud` con empresa autorizada. | El ID se usa al iniciar la cotización. |
| `GET /portal/cotizaciones` | posterior | `portal.cotizaciones.leer` | Paginación → `200 CotizacionPublica[]` por publicación activa más reciente. | Excluir aprobadas sin publicación y las de otra empresa. |
| `GET /portal/cotizaciones/{cotizacionId}` | posterior | `portal.cotizaciones.leer` | ID → `200 CotizacionPublica` obtenido de la publicación activa. | `404` si no hay publicación propia. Proyectar solo los campos previstos. |
| `GET /portal/pedidos` | posterior | `portal.pedidos.leer` | Query `estado?` y paginación → `200 PedidoPublico[]` por fecha de aceptación descendente. | Mostrar solo estados generales permitidos. |
| `GET /portal/pedidos/{pedidoId}` | posterior | `portal.pedidos.leer` | ID → `200 PedidoPublico` con entregas propias. | `fechaAprobada: null` si falta aprobación. Responder `404` para pedido ajeno. |

La portada del portal usa estas consultas directamente en el servidor. Los adjuntos confirmados se abren con el endpoint de archivos de S1. Para evitar exponer datos comerciales internos, materializar la proyección pública antes de devolver JSON o propiedades a un componente de cliente.

### Reportes y evaluación

HU09, HU10 y HU12. `Reporte` contiene `id`, `codigo`, `tipo`, `fuente` (`cliente` o `interna`), `canal` (`portal` o `interno`), referencias opcionales de empresa, pedido, componente y entrega, `fechaReporte`, `horasUso: decimal | null`, `valoracion: numero | null`, `observacion`, `adjuntos`, `estadoVinculo` (`pendiente` o `vinculado`), `estado` y `version`.

`ReportePublico` proyecta `id`, `codigo`, `tipo`, `fechaReporte`, `estado`, referencia de componente o pedido, `valoracion`, `observacion`, `horasUso` y adjuntos propios. `Evaluacion` registra `id`, `reporteId`, `resultado`, `conclusion`, `especialistaId`, `evaluadaEn`, `versionRevisada` y recomendación vinculada si existe. La evaluación no transforma el texto reportado. [Portal y posventa](modelo-y-contratos.md#portal-y-posventa).

| Operación | Ficha | Permiso | Entrada y resultado | Regla decisiva |
| --- | --- | --- | --- | --- |
| `GET /portal/reportes` | posterior | `portal.reportes.leer` | Query `estado?` y paginación → `200 ReportePublico[]` del canal portal de la empresa. | Filtrar después de delimitar la empresa. |
| `POST /portal/reportes` | posterior | `portal.reportes.crear` | Multipart `datos: { entregaId?, pedidoId?, componenteId?, tipo, valoracion?, observacion?, horasUso? }` y fotos opcionales para incidencia → `201 ReportePublico`. Clave. | Resolver una entrega propia. `encuesta` exige entero 1–5. `incidencia` exige observación. `horasUso` ausente o `null` queda desconocido. |
| `GET /portal/reportes/{reporteId}` | posterior | `portal.reportes.leer` | ID → `200 ReportePublico`. | Excluir notas internas y devolver `404` para reporte ajeno o de canal interno. |
| `GET /posventa/reportes` | posterior | `posventa.reportes.leer` | Query `empresaId?`, `componenteId?`, `estado?`, `fuente?` y paginación → `200 Reporte[]` por fecha descendente. | Conservar y distinguir fuente y condición del vínculo. |
| `POST /posventa/reportes` | posterior | `posventa.reportes.crear` | Multipart `datos: { fuente, fechaReporte, observacion, horasUso?, entregaId?, empresaId?, pedidoId?, componenteId? }` y evidencia opcional → `201 Reporte`. Clave. | Fijar canal interno. Si falta identificar la entrega, conservar los datos disponibles con vínculo pendiente. |
| `GET /posventa/reportes/{reporteId}` | posterior | `posventa.reportes.leer` | ID → `200 Reporte`. | Conservar fuente, texto recibido y enlaces a evidencia autorizada. |
| `PATCH /posventa/reportes/{reporteId}/vinculo` | posterior | `posventa.reportes.vincular` | JSON `{ entregaId, motivo, versionEsperada }` → `200 Reporte`. | `409 VINCULO_INCOMPATIBLE` si contradice la empresa, pedido o componente ya confirmado. |
| `GET /posventa/reportes/{reporteId}/evaluaciones` | posterior | `posventa.evaluaciones.leer` | ID y paginación → `200 Evaluacion[]` de más reciente a más antigua. | Conservar decisiones anteriores y recomendación vinculada. |
| `POST /posventa/reportes/{reporteId}/evaluaciones` | posterior | `posventa.evaluaciones.crear` | JSON `{ resultado, conclusion, recomendacion?, versionEsperada }` → `201 { evaluacion: Evaluacion, estadoReporte, version }`. Clave opcional. | `validado`, `observado` o `rechazado` cambia estado. `aclaracion` deja pendiente y agrega historial. Solo una evaluación validada admite recomendación validada. |

Para el reporte cliente, indicar `entregaId` o `pedidoId` con componente cuando resulte necesario identificar una única entrega. Si falta resolver la entrega con esos datos, devolver `422`. Usar `404` cuando el recurso esté fuera del ámbito. La fecha del reporte cliente la asigna el servidor al recibirlo. Para el registro interno, el servidor asigna `tipo: seguimiento` al crear el reporte de ese canal.

## Extensiones del MVP industrial

HU06 separa eventos y avances. `EventoOperacion` devuelve `id`, `operacionId`, `tipo`, `secuencia`, `ocurridoEn` y `actorId`. El servidor asigna autor e instante; el orden efectivo se decide por secuencia persistida. `Avance.duracionMin` se conserva en lectura como proyección histórica. En una operación con eventos, el tiempo de operación se calcula desde eventos y no se suman duraciones de avances al resumen. La entrada previa de duración se admite solo para registros históricos sin eventos; cuando se migran pantallas se omite ese campo para ejecuciones con eventos.

HU18 documenta una interfaz candidata para discutir con HANEX. Sus rutas, archivos y pruebas quedan fuera de la línea base.

HU07 amplía `Inspeccion` con `loteCodigo`, `cantidadInspeccionada` y `mediciones: [{ caracteristica, valor, unidad, toleranciaMin?, toleranciaMax? }]`. En inspecciones nuevas de orden, lote y cantidad son obligatorios. Un control general o histórico sin lote conserva su evidencia y no acredita liberación. `Liberacion` devuelve `id, inspeccionId, ordenId, loteCodigo, cantidad, actorId, creadaEn`. `Recepcion` devuelve `id, ordenId, liberacionId, loteCodigo, cantidad, referencia, actorId, recibidaEn`. Cantidades de piezas son enteras positivas.

| Ruta | Ficha | Permiso | Entrada y salida | Regla |
| --- | --- | --- | --- | --- |
| `GET /operaciones/{operacionId}/eventos` | B2-02 | `produccion.avances.leer` | Paginación → `200 EventoOperacion[]`. | Asignación propia o ámbito de supervisión. |
| `POST /operaciones/{operacionId}/eventos` | B2-02 | `produccion.eventos.crear` | `{ tipo: inicio / pausa / reanudacion / finalizacion, versionEsperada }` → `201 { evento, estado, version }`. Clave. | `409 ESTADO_NO_PERMITE` al romper la secuencia o intentar cerrar con saldo. Un evento no modifica cantidades. |
| `GET /operaciones/{operacionId}/instrucciones` | condicional HU18, sin ficha asignada | `produccion.instrucciones.leer` | Paginación → `200 Vinculo[]`; cada vínculo incluye `id`, `operacionId`, `revisionId` y metadatos autorizados del archivo. | Asignación o alcance autorizado; descarga revalida. |
| `PUT /operaciones/{operacionId}/instrucciones/{revisionId}` | condicional HU18, sin ficha asignada | `produccion.instrucciones.vincular` | `{ versionEsperada }` → `200 { vinculo, version }`. | Revisión aprobada y privada; conservar historial ejecutado. |
| `POST /calidad/inspecciones/{inspeccionId}/liberaciones` | B3-01 | `calidad.liberar` | `{ cantidad, versionEsperada }` → `201 { liberacion, version }`. Clave. | `409 CALIDAD_BLOQUEA_RECEPCION` para lote bloqueado; validar saldo conforme. |
| `GET /ordenes/{ordenId}/recepciones` | B3-01 | `produccion.recepciones.leer` | Paginación → `200 Recepcion[]`. | Incluye totales por lote y saldo liberado en meta, más `versionOrden` para la escritura. |
| `POST /ordenes/{ordenId}/recepciones` | B3-01 | `produccion.recepciones.crear` | `{ liberacionId, cantidad, referencia, versionEsperada }` → `201 { recepcion, version }`. Clave. | `409 SALDO_INSUFICIENTE` por exceso, `409 CALIDAD_BLOQUEA_RECEPCION` por bloqueo y `409 RECEPCION_DUPLICADA` para referencia repetida con otra clave en la misma orden y lote. |
| `POST /referencias/importaciones/vista-previa` | B4-01 | `pedidos.registrar` | Archivo sintético → `200 { huella, filasValidas, errores: [{ fila, campo, mensaje }] }`. | Valida todas las filas sin crear referencias. |
| `POST /referencias/importaciones` | B4-01 | `pedidos.registrar` | Mismo archivo y huella → `201 { importacionId, referenciasCreadas }`. Clave. | Revalida y aplica en transacción; huella distinta o referencia repetida devuelve 409. |

En liberación y recepción, `versionEsperada` y la `version` devuelta pertenecen a la orden. Los cambios efectivos de calidad y recepción incrementan esa versión. La regularización compara la versión de la inspección y devuelve además `versionOrden` cuando afecta a una orden. La escritura valida de nuevo saldo y bloqueo bajo el mismo control de concurrencia. Un reintento autorizado e idéntico recupera el resultado original antes de comparar versiones actuales. Cada recepción parcial exige referencia propia; se compara tras retirar espacios externos y normalizar mayúsculas. El saldo de liberación se comprueba por ID y lote, y la referencia es única por orden y lote.

El resumen de HU19 extiende la proyección de B2-02 con cantidades objetivo, procesadas, conformes, liberadas, recibidas y entregadas por orden. El saldo de producción se conserva y las nuevas métricas tienen origen explícito. El acceso a usuarios y roles requiere capacidad independiente `identidad.roles.administrar`; su mantenimiento inicial puede hacerse con el seed antes de diseñar interfaz de administración.

Compatibilidad: la aplicación actual no consume estos endpoints. Se mantienen las rutas y contratos de fases posteriores para su revisión. Los requisitos nuevos de lote en inspección de orden y eventos en ejecución deben integrarse junto con las pantallas A2-02 y A3-01 antes de publicar esas operaciones. El recorrido de solo lectura de esta rama importa un caso de ejemplo y no usa HTTP.

## Verificación de interoperabilidad

`A4-02` y `B4-02` verifican el recorrido interno con los mismos registros. A prueba navegación y presentación; B prueba permisos, persistencia, cantidades y bloqueos. Las pruebas de publicación y entrega externa se programan con sus historias. [Datos de prueba](modelo-y-contratos.md#datos-de-prueba-compartidos).

## Ejemplos de intercambio

Crear una orden desde el ítem de un pedido apto. Enviar `Idempotency-Key` y conservar la misma clave desde el primer intento hasta su confirmación.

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

## Importación de consumos y preparación técnica

- `POST /api/v1/materiales/importaciones` acepta multipart con area=materiales, archivo, mapping JSON opcional y huella opcional. Devuelve vista previa con 200. Con huella, confirma un lote y devuelve 201. Cambios de huella, duplicados y pérdida de validez devuelven 409.
- `GET /api/v1/produccion/preparaciones?orden=...` lista revisiones de una orden. `?documento=...&operacion=...` permite descargar el PDF fijo al operario asignado. Los lectores técnicos autorizados pueden consultar el documento por revisión.
- `POST /api/v1/produccion/preparaciones` admite accion crear, enviar, aprobar o vincular. Crear recibe orden. Las transiciones reciben revisionId y version. Vincular también recibe operacionId. La versión desactualizada devuelve 409.
