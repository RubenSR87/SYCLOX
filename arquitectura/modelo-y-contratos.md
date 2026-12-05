# Modelo de dominio y reglas de SYCLOX

Los nombres de esta guía identifican los datos que comparten las fichas de A y B. Cada módulo mantiene sus propios registros y ofrece consultas o casos de uso para los demás. Las columnas y migraciones concretas se escriben al ratificar la base relacional. El contrato HTTP usa los nombres de campo del [contrato de API](api-v1.md).

## Identidad y permisos

- `/finanzas` y `/finanzas/{movimiento}` requieren `finanzas.demo.leer`. La tabla y el detalle consultan la misma colección ficticia en memoria. Los indicadores usan los filtros de la tabla y suman importes enteros en céntimos. No hay escrituras financieras ni integración externa.
- Sin sesión, las páginas protegidas redirigen a Acceso y la API devuelve `401`. Las páginas de `403` y `404` conservan el estado HTTP y permiten volver a Módulos. Los errores inesperados muestran un mensaje genérico con reintento.

- Persona, cuenta y rol se modelan por separado. La identidad DEMO nominativa aporta un ID de usuario propio y un nombre visible en `SesionPublica.usuario`. El nombre y el correo no conceden capacidades. Las asignaciones y la auditoría siguen vinculadas al ID original y los permisos provienen del perfil y del alcance vigentes.
- La supervisión de Planta usa `produccion.supervision.leer` y conserva el alcance de empresa. Ejecutar eventos y avances sigue requiriendo asignación. La administración usa `identidad.usuarios.leer` e `identidad.roles.administrar` para delegar solo roles adicionales autorizados. `versionRoles` protege contra escrituras concurrentes y la bitácora se guarda en la misma transacción JSON que la asignación. La adaptación relacional deberá conservar ambas garantías.

- `UsuarioRecord.alcanceGlobal` permite conceder explícitamente el alcance de empresas activas. Para registros ordinarios, `empresasPermitidas: null` sin esa concesión resuelve a una lista vacía. Las cuentas técnicas sintéticas anteriores tienen una transición identificada por ID, perfil y correo de prueba. Los roles combinados comparten la misma lista de empresas. La separación de concesiones por rol y empresa requiere una extensión de modelo futura.
- `ordenes.asignadas.leer` abre la proyección de avances únicamente para operaciones asignadas al actor, distinta de `ordenes.leer`. La descarga con `catalogo.planos.asignados.leer` comprueba actor, empresa, operación, componente y archivo vigente confirmado. Una revisión fijada por operación corresponde a HU18.
- El adaptador activo es JSON. Al transportar el modelo a PostgreSQL, almacenar la concesión global explícita y separar membresías de cliente de las concesiones internas de empresa. Los permisos efectivos siguen resolviéndose en servidor con las operaciones vigentes.

- B resuelve un `Actor` en servidor con `usuarioId`, `ambito` (`interno` o `cliente`), `empresaId` activa para cliente y `permisos` efectivos. Comprueba cuenta habilitada, sesión no vencida ni revocada y membresía cliente activa. Una cuenta cliente usa una empresa activa por sesión en el alcance inicial. La sesión pública solo devuelve ID, nombre, ámbito, empresa visible y acciones permitidas.
- Una acción protegida comprueba sesión, permiso y acceso al registro, en ese orden. El portal consulta y escribe desde la empresa de sesión. El ámbito interno también verifica el alcance concedido cuando el recurso pertenece a una empresa. Un filtro enviado por el navegador solo puede acotar ese alcance.
- B mantiene el vínculo de perfil a permisos. Los códigos de operación aparecen en el contrato de API. El rol o el menú del navegador no sirven como prueba de autorización. Separar en particular `catalogo.leer`, `catalogo.editar` y `catalogo.planos.leer`, así como `cotizaciones.decidir` y `cotizaciones.publicar`. Un archivo se autoriza por su vínculo y el permiso de lectura correspondiente.
- La matriz revisada sigue siendo provisional. Para pruebas, conceder capacidades concretas a cuentas sintéticas. Toda concesión real se asigna explícitamente en `B1-01`. La consulta de sesión permite navegar, pero el caso de uso vuelve a comprobar las reglas cada vez que lee o escribe.

## Registros y responsables

| Registro y dueño | Relación y datos mínimos | Quién lo consume |
| --- | --- | --- |
| **Usuario, empresa, membresía y sesión · B** | Cuenta y sesión del proveedor vinculadas por ID de usuario. Empresa y membresía determinan el alcance. Roles y permisos se asignan en servidor. | Todos los módulos. |
| **Componente y revisión de plano · B** | ID, número de parte normalizado, descripción, material, dimensiones con unidades, procesos, versión de edición y revisión vigente opcional. Cada revisión apunta a un archivo privado y conserva quién la vinculó y cuándo. | Catálogo de A, cotización, pedido, orden y trazabilidad. |
| **Archivo privado · B y módulo de origen** | El servicio de B guarda ID, clave de almacenamiento, tipo, bytes y nombre seguro. El módulo de origen conserva recurso, vínculo, autor y fecha. | Catálogo, calidad, solicitudes y posventa. |
| **Solicitud · B** | Empresa, descripción, cantidad, referencia o contacto, anexos, estado y fecha de recepción. Una cotización puede referenciarla como origen. | Portal y bandeja Comercial. |
| **Cotización y versión · B** | Empresa, origen y referencia EMITE opcional. Una versión conserva cantidad, moneda, insumos, supuestos, margen, advertencias, importe y fecha propuesta. El ID de cotización agrupa versiones inmutables en sus valores comerciales. | Revisión de B y seguimiento del cliente. |
| **Decisión y publicación · B** | Decisión, versión exacta, autor, fecha, confirmación de fecha y motivo. La publicación señala el ID de la versión aprobada y congela su proyección cliente. | A consulta la publicación activa en el portal. |
| **Pedido aceptado y orden · B** | Empresa, referencia y fecha de aceptación, ítems con componente y cantidad, versión comercial de origen si existe. La orden enlaza un ítem, copia las referencias coherentes, registra fecha requerida, prioridad, saldo, estado y versión. | A lista y programa órdenes. Calidad y materiales consultan la misma orden. |
| **Programación, operación y avance · B** | Orden, secuencia, proceso, máquina, operario, turno o intervalo, prioridad y fecha prevista. Cada avance guarda operación, máquina, cantidad, duración, fecha y autor. Los ajustes conservan el original. | B consulta avance y saldo para trazabilidad y entrega. |
| **Inspección, consumo y entrega · B** | Inspección por orden o componente, resultado y certificado opcional. Consumo por orden/material/unidad. Una entrega conserva orden, pedido, ítem o lote, empresa, componente y fecha. | A usa el resumen público del pedido. B usa entrega y origen al registrar reportes. |
| **Reporte y evaluación · B** | Reporte de fuente cliente o interna, vínculo cuando se conoce, observaciones, horas opcionales, evidencia y estado. Evaluación y recomendación son registros vinculados. | Portal muestra la proyección del reporte. Ingeniería y Calidad consultan conclusiones autorizadas. |

Las referencias de auditoría incluyen actor, fecha y motivo cuando la ficha lo exige. Una corrección conserva la información original y el valor aplicado. Los importes y las cantidades fraccionarias se almacenan con precisión decimal. Los datos privados se entregan mediante objetos explícitos por consumidor.

## Catálogo y archivos

La primera versión del catálogo técnico es interna. Normalizar el número de parte con espacios externos retirados y mayúsculas para comparar. B confirma si su unicidad final es global o por ámbito. Especificaciones, revisión de plano e historial se pueden consultar por separado. La ficha vacía de antecedentes sigue siendo válida. Una revisión nueva reemplaza el puntero vigente de forma atómica y una carga rechazada conserva el plano anterior.

El servicio de archivos entrega únicamente archivos autorizados mediante el recurso asociado. Al crear un vínculo a un archivo existente, comprobar permiso sobre el origen y sobre el destino. Una escritura con adjuntos confirma los datos y vínculos juntos. Si el almacenamiento del archivo y la base no comparten transacción, limpiar el archivo temporal cuando falle la escritura y nunca servir archivos sin vínculo confirmado.

## Cotización y pedido

1. Comercial identifica empresa y origen autorizado en un componente o solicitud. Captura insumos, tiempos, precios de referencia y supuestos. Los costos inciertos se registran como advertencias y un supuesto manual conserva su justificación. La vigencia usa la fecha de referencia disponible y la fecha usada para calcular. Una cifra ausente queda pendiente.
2. El cálculo inicial aplica el porcentaje como recargo sobre costo. `precioUnitario = redondear(costoUnitario × (1 + margenPct / 100), 2)` e `importeTotal = precioUnitario × cantidad` en la misma moneda. Registrar datos de entrada y resultado. El redondeo comercial de desarrollo es a dos decimales, con mitades hacia arriba. Un cálculo incompleto deja el precio o total en `null` donde corresponda y marca si bloquea la decisión. Comercial confirma cualquier cambio de fórmula antes de migrar versiones emitidas.
3. Una versión pasa de `borrador` a `pendiente_revision`. La decisión humana la lleva a `aprobada`, `observada` o `rechazada`. Observar y rechazar requieren motivo. Para aprobar se exige importe, fecha explícitamente confirmada e inexistencia de bloqueos críticos. Modificar precio, fecha, supuestos o cantidad genera otra versión en borrador. Una versión desplazada por otra en edición deja de recibir decisiones nuevas.
4. Publicar registra una salida cliente con la versión exacta aprobada. La publicación vigente anterior se conserva mientras exista un borrador o revisión nueva. Una decisión sobre la versión nueva por sí sola no cambia lo que ve el cliente. La siguiente publicación válida reemplaza el puntero activo. El contenido de las publicaciones previas queda en historial interno.
5. Un pedido exige evidencia de aceptación registrada por un usuario autorizado. La referencia manual puede venir de EMITE u otro documento interno. Si enlaza una versión de SYCLOX, verificar versión aprobada, empresa y coherencia de componentes; la aceptación conserva esa versión aunque después cambie la publicación activa. La fecha aprobada del pedido se copia de la versión aplicable. Una fecha operativa posterior solo se expone si pasa su aprobación correspondiente.

## Orden y producción

- Referencia aceptada e ítem tienen IDs opacos, origen, clave externa única por ámbito y origen, empresa, componente y cantidad aceptada. La orden enlaza el ítem y conserva número visible, objetivo, prioridad y versión. Validar saldo del ítem al crear o ampliar una orden.
- Operación tiene ID, orden, secuencia única, proceso, objetivo y versión. La asignación identifica operación, máquina, usuario y ventana o turno. Preservar asignaciones históricas. Comprobar solapes por máquina y usuario entre órdenes. Si solo se conoce el turno o día usar su ventana completa. Bloquear solapes en MVP.
- Estados de operación: pendiente → en curso → pausada → en curso → finalizada. Registrar eventos con ID, secuencia, instante UTC y actor. Finalizar desde en curso con objetivo alcanzado en el escenario lineal. Sumar solo intervalos activos. Producción, asistencia y remuneración usan registros y reglas independientes.
- El avance identifica operación, asignación y actor. Exigir cantidad positiva, operación en curso y asignación vigente. En secuencia lineal, lo procesado en el paso anterior limita lo disponible en el siguiente. Ajustes con permiso y motivo preservan el original. Rechazar ajustes que invaliden cantidades de pasos posteriores. Ratificar reglas de retrabajo y rutas paralelas.
- Estados de orden: pendiente, programada, en producción, pendiente de calidad, pendiente de recepción y recibida. El saldo de fabricación se obtiene de la última operación. Su cierre habilita calidad. La recepción parcial conserva saldo abierto. La entrega externa es un movimiento posterior independiente.

## Calidad materiales y trazabilidad

- Cada lote identifica piezas concretas de la orden. La suma de lotes no supera lo procesado en la operación final. La inspección identifica lote, componente, cantidad, mediciones, autor y fecha; la regularización conserva el original. Una reinspección referencia el lote existente.
- La liberación identifica inspección, lote, cantidad, actor e instante. Exige conformidad efectiva y ausencia de bloqueo. Una inspección posterior conforme requiere resolución explícita de la no conformidad anterior. Confirmar cuándo es obligatorio el certificado privado.
- Recepción identifica orden, liberación, lote, cantidad, referencia, actor e instante. Admite cantidades parciales hasta el saldo liberado. Un bloqueo posterior impide nuevas recepciones y conserva anteriores. No reducir una liberación por debajo de lo recibido. La entrega externa posterior consume saldo recibido apto.
- Consumo decimal positivo en unidad admitida. Agrupar por material y unidad; el ajuste conserva original y motivo. Cero anula. Orden cerrada rechaza escritura ordinaria.
- Mostrar procesadas, conformes, liberadas, recibidas y entregadas como métricas separadas. No sumar recuentos de operaciones sucesivas. Filtrar trazabilidad y archivos por permiso de origen.

## Límites entre cronómetro, fabricación y recepción

| Hecho | Efecto y límite |
| --- | --- |
| Evento de cronómetro | Inicio, pausa, reanudación y fin cambian el estado de operación. El servidor fija el instante y la secuencia. Pausa y fin cierran un intervalo activo. El tiempo mostrado durante un intervalo abierto es provisional. Los eventos no aportan piezas. |
| Avance | Suma piezas a su operación mientras está en curso. El saldo de fabricación usa la última operación. Si dos operaciones procesan 50, la orden reporta 50. Los tiempos históricos en avances no se suman a los intervalos del reloj. |
| Cierre de operación | Finalizar exige operación en curso y objetivo efectivo alcanzado. Alcanzarlo mediante un avance no finaliza el reloj automáticamente. Solo el cierre final habilita inspección de esa fabricación. Ajustes ordinarios antes del cierre conservan el original y validan saldos de pasos posteriores; correcciones posteriores al cierre quedan pendientes de política. |
| Inspección y liberación | La inspección registra resultado efectivo y evidencia; la liberación exige acción explícita y saldo conforme del lote. Para contar conformes, usar el dictamen efectivo por lote y mantener las reinspecciones en el historial. Un dictamen posterior conforme no resuelve automáticamente un bloqueo abierto. |
| Recepción | Consume saldo de una liberación del mismo lote y orden con permiso de recepción. Cada movimiento parcial usa una referencia única dentro de orden y lote. Repetir clave y contenido devuelve el mismo movimiento; repetir la referencia con otra clave devuelve conflicto. Un bloqueo posterior conserva la recepción existente y evita otra. |

Eventos y avances se serializan sobre la operación. Cierre final, inspección, regularización, liberación y recepción coordinan sus cambios sobre la orden y el lote en una transacción. La regularización devuelve la versión de la orden cuando cambia su estado efectivo. Probar con transacciones independientes: dos avances de 7 sobre saldo 10; cierre concurrente con avance final; dos recepciones de 15 sobre saldo 20; y bloqueo concurrente con recepción. En esta última carrera, una recepción confirmada antes del bloqueo permanece auditada. Una posterior al bloqueo se rechaza. Solo los efectos confirmados suman a los indicadores.

## Arquitectura y persistencia propuestas

Monolito modular con Next.js y TypeScript. Las rutas y handlers en `src/app` son adaptadores de entrada. Los módulos poseen reglas, comandos y consultas. Los comandos reciben actor y puertos de repositorio y transacción. Las consultas devuelven proyecciones explícitas. `src/server` alojará identidad, conexión y adaptadores técnicos. Archivos e integraciones usan puertos independientes.

PostgreSQL es candidato por relaciones, restricciones y transacciones. Prisma es candidato por migraciones y acceso tipado; probar restricciones e intervalos que puedan requerir SQL en migraciones. Better Auth es candidato para cuenta y sesión; el RBAC queda en SYCLOX. Antes de instalar, B1-01 verifica versiones, motores y lockfile, compatibilidad con Node y Next del repo, rollback local y revocación en runtime Node. Comparar mantenimiento frente a SQL directo y el proveedor de identidad disponible.

Validar identidad, capacidad y ámbito en servidor. Bloquear el ítem, operación u orden/lote correspondiente y repetir las comprobaciones de saldo dentro de la transacción. Adquirir locks en orden estable y serializar reservas de recursos o aplicar restricción equivalente. Cantidades, versión, auditoría e idempotencia se confirman juntas. Usar claves únicas para origen y reintento. Reintentar conflictos transitorios de forma acotada. Auditar actor, instante, acción, recurso, versión y motivo sin secretos. Traducir fallos de dominio a códigos HTTP y asociar fallos internos a un identificador de correlación.

## Portal y posventa

- Toda solicitud nace en `recibida` con empresa de sesión. Comercial usa el mismo ID como origen de cotización. Para la vista inicial, derivar `en_atencion` cuando se inicia una cotización vinculada y `oferta_publicada` cuando existe una publicación activa. Los estados pueden proyectarse a partir de los registros de dominio.
- El portal envía solo identificador público, descripción o asunto propio, fecha, estado y datos autorizados. Para cotización toma importe y fecha de la publicación activa. Para pedido usa `aceptado`, `en_fabricacion` o `entregado` a partir de sus órdenes y entregas, y la fecha aprobada disponible. Si falta esa fecha, mostrar **Pendiente de confirmación**.
- El reporte cliente se vincula a un componente recibido vía entrega propia. Si la entrada es el pedido, el servidor confirma que haya una entrega conforme a ese componente. El reporte interno permite vínculo pendiente cuando falten identificadores. La condición de vínculo se guarda aparte del estado de revisión.
- Los reportes se crean en `pendiente_revision`. Un especialista registra `validado`, `observado` o `rechazado` con conclusión. Una solicitud de aclaración agrega una evaluación y mantiene el reporte en `pendiente_revision`. Una recomendación técnica validada se vincula a la evaluación validada y al componente si está identificado. La fuente y el texto recibido permanecen disponibles. En el portal solo se muestra el estado público del reporte.
- Las horas de uso desconocidas se representan con `null`. Un cero informado se conserva como valor. La encuesta requiere una valoración. La incidencia requiere observación y admite fotos y datos de uso. Los documentos conservan el permiso de su origen.

## Datos de prueba compartidos

| Caso sintético | Qué debe preparar su dueño |
| --- | --- |
| `emp-demo-a` y `emp-demo-b` | B configura dos empresas, una cuenta cliente por empresa, una cuenta interna habilitada y una deshabilitada. B define permisos de prueba separados para consulta, edición, archivos, decisión, publicación y calidad. |
| `cmp-demo-1` y `cmp-demo-2` | B crea un componente en cada escenario de búsqueda. Usar `NP-DEMO-01` con PDF privado de una página y revisión `R1`, y otro componente sin plano ni antecedentes. A verifica ambas fichas y el permiso independiente del PDF. |
| `ped-demo-a1` y `ord-demo-a1` | B prepara pedido aceptado de A, un ítem de `cmp-demo-1` y 50 piezas. Crear una orden mediante API y usar su ID real al probar. B prepara otro pedido equivalente en B para cruces de ámbito. |
| Cálculo de 12 unidades | A usa costo unitario `365.50 USD` y recargo `20`. Debe resultar `438.60` unitario y `5263.20` de lote. B aprueba y publica la versión 1. Un borrador posterior y un registro con advertencia crítica permiten verificar la separación de estados. |
| Ejecución y recepción | B prepara dos operaciones para 50 piezas. En etapa intermedia la última lleva 40 y queda saldo 10. Al completar las 50, inspeccionar lotes de 40 conformes y 10 bloqueadas. Liberar 40 y recibir 20 deja 20 disponibles. Probar rechazo del lote bloqueado y consumos en dos unidades. |
| Solicitud y reporte | A envía una solicitud por empresa. B envía un reporte para la entrega de A con `horasUso: null` y una foto sintética. A y B ejecutan listados y descargas con ambas sesiones. |

Los identificadores anteriores nombran escenarios. Si los genera la base, las pruebas conservan los IDs devueltos al crear. Los archivos y cuentas usados para validar corresponden a datos de desarrollo. [Entregas de A](plan-desarrollador-a.md), [entregas de B](plan-desarrollador-b.md).

## Consumos importados y revisiones técnicas

Las colecciones JSON opcionales conservan compatibilidad con estados anteriores. `importacionesMateriales` guarda lote, huella, archivo de origen, autor, fecha y relación entre referencias externas, órdenes y consumos. La clave de duplicado combina empresa e identificador externo. El lote se confirma en una sola transacción.

`preparacionesTecnicas` relaciona componente, orden y archivo PDF confirmado. Conserva revisión del catálogo, versión de concurrencia, estado e historial con autor, fecha y acción. `instruccionesOperacion` fija una revisión aprobada antes del inicio. Los registros de ejecución conservan sus contratos de cantidades y tiempos.
