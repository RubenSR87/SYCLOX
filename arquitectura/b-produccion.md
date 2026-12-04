# Integración de producción de B

## Alcance y contratos

El almacenamiento JSON y los servicios de sesión, programación, asignaciones, avances, archivos y listado de órdenes existían al iniciar esta entrega. También existían las vistas de A, los puertos TypeScript y el resumen HU19. La creación y edición de órdenes, los eventos del reloj, los materiales, la calidad, la recepción y la trazabilidad todavía dependían de endpoints faltantes o de adaptadores sintéticos.

| Ficha | Casos de uso | API bajo `/api/v1` |
| --- | --- | --- |
| B1-02 · HU04 | Referencias con saldo, consulta, creación y edición de orden | `GET /pedidos-aceptados`, `GET/POST /ordenes`, `GET/PATCH /ordenes/{ordenId}` |
| B2-01 · HU05 | Exclusión por máquina y persona, ventanas adyacentes, versión, conservación del historial | `GET/PUT /ordenes/{ordenId}/programacion` |
| B2-02 · HU06/HU19 | Reloj por operación, asignación, avance y ajuste auditado, balance por orden y total | `GET/POST /operaciones/{id}/eventos`, `GET/POST /operaciones/{id}/avances`, `POST /avances/{id}/ajustes`, `GET /planta/asignaciones`, `GET /operacion/resumen` |
| B3-02 · HU08 | Consumos decimales, separación por unidad, ajustes y anulación con historial | `GET/POST /ordenes/{id}/consumos`, `POST /consumos/{id}/ajustes` |
| B3-01 · HU07/HU17/HU19 | Inspección, certificado privado, regularización, liberación, recepción parcial y cronología | `GET/POST /calidad/inspecciones`, `GET /calidad/inspecciones/{id}`, `PUT .../{id}/certificado`, `POST .../{id}/regularizaciones`, `POST .../{id}/liberaciones`, `GET/POST /ordenes/{id}/recepciones`, `GET /trazabilidad` |

Los puertos de órdenes, programación, ejecución, calidad, recepción, materiales y dashboard cuentan con implementación HTTP. Los formularios conectados usan el adaptador real. Calidad, recepción y materiales de una orden hidratada cargan los datos iniciales desde servicios de servidor. Los adaptadores sintéticos quedan disponibles para pruebas de contrato y el recorrido de demostración conserva sus propios datos. Los cambios en archivos de A se limitan a conectar datos, quitar el fallback sintético en producción y sincronizar el reloj persistido. Certificados expone la API de adjuntos y conserva el flujo visual existente.

La excepción de solapes existente en JSON queda condicionada a ratificación (`SYCLOX_ALLOW_SCHEDULE_CONFLICTS=true`), a permiso explícito y a motivo. El MVP y el esquema relacional bloquean solapes por defecto. Los avances históricos previos al reloj siguen legibles y aceptan el flujo anterior mientras la operación carezca de eventos. Una vez adoptado el reloj, pausa y finalización impiden nuevas escrituras de avance y el cierre explícito de la última operación habilita la inspección. Las inspecciones heredadas sin lote ni cantidad siguen legibles, pero requieren registro válido de lote para liberar piezas.

En HU04, la fuente sigue siendo la colección persistida de referencias aceptadas. Una instalación con todos los ítems ya asignados devuelve el listado vacío; el caso de prueba incorpora su referencia de 50 piezas solo en datos temporales. El registro de aceptación comercial y la importación mantienen el alcance posterior del plan.

## Persistencia relacional

El esquema [b-produccion-001.sql](b-produccion-001.sql) es el piloto versionado. Conserva claves foráneas de empresa, ítem y componente; unicidad de orden, secuencia, lote y referencia de recepción; exclusión GiST de ventanas activas; y cantidades de consumo en `numeric(18,3)`. JSON conserva cadenas de tres decimales y calcula sobre milésimas enteras. La semilla SQL es exclusiva del piloto.

| Invariante | Transacción del adaptador relacional |
| --- | --- |
| Sobreasignación de referencia | Bloquear la fila del ítem con `FOR UPDATE`, recalcular el compromiso bajo ese bloqueo y registrar la orden y su clave en la misma transacción. La edición usa el mismo ítem y compara versión. |
| Reprogramación | Bloquear la orden, verificar la versión y el historial, y aplicar el plan completo en una transacción. Las restricciones de exclusión usan intervalos semiabiertos `[inicio, fin)`. Mapear conflictos de exclusión a `CONFLICTO_PROGRAMACION`. |
| Avance, ajustes y reloj | Bloquear primero la orden y después sus operaciones por secuencia. Verificar avance anterior y posterior, la versión y el estado del reloj con los mismos bloqueos antes de escribir. |
| Calidad, recepción y materiales | Tomar primero el bloqueo de orden. Para calidad y recepción, continuar con inspección y liberación. Leer y recalcular cantidades bajo esos bloqueos. Serializar bloqueo de calidad y recepción del mismo lote. Consumos verifica además que la orden no esté cerrada. |
| Reintentos | Reservar la clave única y comparar huella. Persistir respuesta y efecto en la misma transacción. Revalidar autorización antes de devolver un resultado guardado. |

Ejecutar `npm run build` y `npm run test:hu16` para los casos HTTP integrados sobre JSON. Las pruebas usan un directorio temporal distinto del almacenamiento de trabajo. Para el piloto SQL, definir `SYCLOX_PG_BIN` con el directorio de binarios y ejecutar `node tests/verify-postgres-b.mjs`. El script crea un clúster local nuevo, con su propia contraseña aleatoria y puerto loopback. Aplica las migraciones y comprueba colisiones, bloqueo de ítem desde dos conexiones, revocación y reinicio. El piloto no configura el backend Next.js para PostgreSQL.

El piloto incluye transacciones SQL independientes para avance contra cierre y bloqueo de calidad contra recepción. Todavía falta repetir la suite HTTP con un adaptador relacional, integrar la reserva de claves de idempotencia, comprobar rollback de archivos externos y migrar registros JSON sin pérdida. Coordinar con A la carga paginada cuando una orden supere los límites iniciales de vista y una interfaz para adjuntar certificados. HANEX debe ratificar la excepción de solapes, unidades por material, criterios y mediciones de aceptación, responsables de regularizar y recibir, política de corrección tras recepción y entorno definitivo.
