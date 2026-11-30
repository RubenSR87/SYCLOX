# Modelo de dominio y reglas de SYCLOX

Los nombres de esta guía identifican los datos que comparten las fichas de A y B. Cada módulo mantiene sus propios registros y ofrece consultas o casos de uso para los demás. Las columnas y migraciones concretas se escriben al ratificar la base relacional. El contrato HTTP usa los nombres de campo del [contrato de API](api-v1.md).

## Identidad y permisos

- A resuelve un `Actor` en servidor con `usuarioId`, `ambito` (`interno` o `cliente`), `empresaId` activa para cliente y `permisos` efectivos. Comprueba cuenta habilitada, sesión no vencida ni revocada y membresía cliente activa. Una cuenta cliente usa una empresa activa por sesión en el alcance inicial. La sesión pública solo devuelve ID, nombre, ámbito, empresa visible y acciones permitidas.
- Una acción protegida comprueba sesión, permiso y acceso al registro, en ese orden. El portal consulta y escribe desde la empresa de sesión. El ámbito interno también verifica el alcance concedido cuando el recurso pertenece a una empresa. Un filtro enviado por el navegador solo puede acotar ese alcance.
- B mantiene el vínculo de perfil a permisos. Los códigos de operación aparecen en el contrato de API. El rol o el menú del navegador no sirven como prueba de autorización. Separar en particular `catalogo.leer`, `catalogo.editar` y `catalogo.planos.leer`, así como `cotizaciones.decidir` y `cotizaciones.publicar`. Un archivo se autoriza por su vínculo y el permiso de lectura correspondiente.
- La matriz revisada sigue siendo provisional. Para pruebas, conceder capacidades concretas a cuentas sintéticas. Toda concesión real se asigna explícitamente en `B1-01`. La consulta de sesión permite navegar, pero el caso de uso vuelve a comprobar las reglas cada vez que lee o escribe.

## Registros y responsables

| Registro y dueño | Relación y datos mínimos | Quién lo consume |
| --- | --- | --- |
| **Usuario, empresa, membresía y sesión · A** | Cuenta y sesión del proveedor vinculadas por ID de usuario. Empresa y membresía determinan el alcance. Roles y permisos se asignan en servidor. | Todos los módulos. |
| **Componente y revisión de plano · B** | ID, número de parte normalizado, descripción, material, dimensiones con unidades, procesos, versión de edición y revisión vigente opcional. Cada revisión apunta a un archivo privado y conserva quién la vinculó y cuándo. | Catálogo de A, cotización, pedido, orden y trazabilidad. |
| **Archivo privado · A y módulo de origen** | El servicio de A guarda ID, clave de almacenamiento, tipo, bytes y nombre seguro. El módulo de origen conserva recurso, vínculo, autor y fecha. | Catálogo, calidad, solicitudes y posventa. |
| **Solicitud · A** | Empresa, descripción, cantidad, referencia o contacto, anexos, estado y fecha de recepción. Una cotización puede referenciarla como origen. | Portal y bandeja Comercial. |
| **Cotización y versión · A** | Empresa, origen y referencia EMITE opcional. Una versión conserva cantidad, moneda, insumos, supuestos, margen, advertencias, importe y fecha propuesta. El ID de cotización agrupa versiones inmutables en sus valores comerciales. | Revisión de B y seguimiento del cliente. |
| **Decisión y publicación · B** | Decisión, versión exacta, autor, fecha, confirmación de fecha y motivo. La publicación señala el ID de la versión aprobada y congela su proyección cliente. | A consulta la publicación activa en el portal. |
| **Pedido aceptado y orden · B** | Empresa, referencia y fecha de aceptación, ítems con componente y cantidad, versión comercial de origen si existe. La orden enlaza un ítem, copia las referencias coherentes, registra fecha requerida, prioridad, saldo, estado y versión. | A lista y programa órdenes. Calidad y materiales consultan la misma orden. |
| **Programación, operación y avance · A** | Orden, secuencia, proceso, máquina, operario, turno o intervalo, prioridad y fecha prevista. Cada avance guarda operación, máquina, cantidad, duración, fecha y autor. Los ajustes conservan el original. | B consulta avance y saldo para trazabilidad y entrega. |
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

| Estado de orden de la primera implementación | Evento que lo establece |
| --- | --- |
| `pendiente` | B crea desde pedido aceptado con cantidad pendiente inicial. |
| `programada` | A guarda la primera programación autorizada. |
| `en_produccion` | A registra un avance efectivo y aún queda saldo final. |
| `pendiente_calidad` | La operación final alcanza la cantidad programada. |
| `entregada` | B registra entrega autorizada con saldo cerrado y condición de calidad satisfecha. |

- Vincular la orden a un ítem. Con un solo ítem se puede resolver por pedido y componente. Validar la suma de las cantidades de órdenes activas contra la cantidad del ítem. La referencia de S1 usa una orden por ítem. En estado inicial se permite ajustar el subconjunto de campos de `B1-05`. Los cambios de etapa provienen de operaciones, avances o entrega.
- A programa secuencia, proceso, máquina, operario y fecha o turno. Para un mismo recurso, considerar intervalos solapados dentro de la misma orden y entre órdenes. Si solo se conoce el turno, usar su intervalo registrado. Una advertencia de conflicto identifica únicamente las referencias que el actor puede consultar. Tras el primer avance, una reprogramación conserva las operaciones con historial y el ID de la operación que determina el saldo final.
- Cada operación conserva su cantidad efectiva. El saldo de una operación es su objetivo menos sus avances efectivos. El avance visible de la orden se deriva de la última operación programada, con el tamaño del lote como objetivo inicial. Así una pieza que pasa por dos operaciones se cuenta una vez en el saldo de la orden. Sin programación, el saldo inicial es la cantidad de orden. Después de una corrección recalcular el saldo y, si corresponde, volver de `pendiente_calidad` a `en_produccion`. La orden entregada queda cerrada para cambios ordinarios.
- Validar estado, asignación, saldo y reintento dentro de la escritura. Para concurrencia, hacer que los cambios sobre el ítem o el saldo contiendan por el mismo registro o una actualización condicional equivalente. La entrega y los cambios de calidad que puedan bloquearla se coordinan sobre la misma orden. El resultado persiste con el avance, ajuste o entrega en la misma transacción.

## Calidad materiales y trazabilidad

- La inspección conserva el resultado original y el ámbito orden o componente. La regularización indica cuál inspección resuelve y conserva motivo, evidencia y responsable. Un certificado ausente se muestra como pendiente. Una inspección conforme posterior no elimina por sí sola una no conformidad abierta.
- La entrega inicial es completa. Requiere saldo final cerrado y control conforme de la orden, con las no conformidades aplicables resueltas. Una inspección general del componente se muestra en trazabilidad, pero solo libera una orden si quedó vinculada a esa fabricación. B ratifica si también se exige certificado emitido antes de liberar.
- El consumo registra cantidad positiva, material y unidad autorizada, y conserva el previsto si existe. Agrupar cantidades por material **y unidad**. Los ajustes con motivo conservan la fila original y recalculan el valor efectivo. Cero en un ajuste autorizado representa anulación del movimiento.
- La cronología reúne solo eventos registrados y permitidos de orden, avances efectivos e historial de ajuste, consumos, inspecciones, certificados, entrega y reportes vinculados cuando ya existan. El origen de cada evento permite abrir su recurso con la autorización habitual.

## Portal y posventa

- Toda solicitud nace en `recibida` con empresa de sesión. Comercial usa el mismo ID como origen de cotización. Para la vista inicial, derivar `en_atencion` cuando se inicia una cotización vinculada y `oferta_publicada` cuando existe una publicación activa. Los estados pueden proyectarse a partir de los registros de dominio.
- El portal envía solo identificador público, descripción o asunto propio, fecha, estado y datos autorizados. Para cotización toma importe y fecha de la publicación activa. Para pedido usa `aceptado`, `en_fabricacion` o `entregado` a partir de sus órdenes y entregas, y la fecha aprobada disponible. Si falta esa fecha, mostrar **Pendiente de confirmación**.
- El reporte cliente se vincula a un componente recibido vía entrega propia. Si la entrada es el pedido, el servidor confirma que haya una entrega conforme a ese componente. El reporte interno permite vínculo pendiente cuando falten identificadores. La condición de vínculo se guarda aparte del estado de revisión.
- Los reportes se crean en `pendiente_revision`. Un especialista registra `validado`, `observado` o `rechazado` con conclusión. Una solicitud de aclaración agrega una evaluación y mantiene el reporte en `pendiente_revision`. Una recomendación técnica validada se vincula a la evaluación validada y al componente si está identificado. La fuente y el texto recibido permanecen disponibles. En el portal solo se muestra el estado público del reporte.
- Las horas de uso desconocidas se representan con `null`. Un cero informado se conserva como valor. La encuesta requiere una valoración. La incidencia requiere observación y admite fotos y datos de uso. Los documentos conservan el permiso de su origen.

## Datos de prueba compartidos

| Caso sintético | Qué debe preparar su dueño |
| --- | --- |
| `emp-demo-a` y `emp-demo-b` | A configura dos empresas, una cuenta cliente por empresa, una cuenta interna habilitada y una deshabilitada. B define permisos de prueba separados para consulta, edición, archivos, decisión, publicación y calidad. |
| `cmp-demo-1` y `cmp-demo-2` | B crea un componente en cada escenario de búsqueda. Usar `NP-DEMO-01` con PDF privado de una página y revisión `R1`, y otro componente sin plano ni antecedentes. A verifica ambas fichas y el permiso independiente del PDF. |
| `ped-demo-a1` y `ord-demo-a1` | B prepara pedido aceptado de A, un ítem de `cmp-demo-1` y 50 piezas. Crear una orden mediante API y usar su ID real al probar. B prepara otro pedido equivalente en B para cruces de ámbito. |
| Cálculo de 12 unidades | A usa costo unitario `365.50 USD` y recargo `20`. Debe resultar `438.60` unitario y `5263.20` de lote. B aprueba y publica la versión 1. Un borrador posterior y un registro con advertencia crítica permiten verificar la separación de estados. |
| Avance y entrega | A prepara dos operaciones para 50 piezas. La última lleva 31. Registrar 9 deja saldo 10. B añade dos unidades de medida de consumo, una inspección no conforme y su regularización. Tras completar fabricación y liberar, B registra la entrega propia. |
| Solicitud y reporte | A envía una solicitud por empresa. B envía un reporte para la entrega de A con `horasUso: null` y una foto sintética. A y B ejecutan listados y descargas con ambas sesiones. |

Los identificadores anteriores nombran escenarios. Si los genera la base, las pruebas conservan los IDs devueltos al crear. Los archivos y cuentas usados para validar corresponden a datos de desarrollo. [Entregas de A](plan-desarrollador-a.md), [entregas de B](plan-desarrollador-b.md).
