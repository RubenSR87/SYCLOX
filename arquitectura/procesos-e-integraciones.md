# Procesos e integraciones

## AS-IS observado

Se recibe un requerimiento, se prepara documentación y se programa o prepara mecanizado CNC. Los operarios reciben instrucciones y cantidades impresas. Las piezas pasan por máquinas u operaciones y luego por acabado y verificación dimensional. Las piezas verificadas se entregan internamente a Elsi Camarena. Falta confirmar si existe un registro digital sistemático de eventos, tiempos y cantidades parciales.

## TO-BE propuesto

1. Planeamiento selecciona referencia aceptada e ítem autorizado y crea una orden.
2. Programa operaciones, asigna recursos y vincula la revisión técnica cuando se confirme su uso.
3. El operario registra eventos de ejecución y cantidades dentro de su asignación.
4. Calidad verifica medidas y libera cantidad conforme por lote. Materiales puede registrar consumos en paralelo.
5. Recepción confirma piezas liberadas. Planeamiento y Dirección consultan avance, saldo y bloqueos. La entrega externa requiere su propio registro.

## Flujo persistido actual

El escenario nominativo usa a Cesia para registrar el requerimiento y preparar su cotización, Karen para crear y programar desde una referencia aceptada, Aldair o el operario asignado para ejecutar, Materiales para consumos, una cuenta técnica de Calidad para inspeccionar y liberar, Elsi para recibir y Javier para supervisar el balance consolidado. Los consumos y la coordinación pueden correr en paralelo. La prueba conecta la cotización a una referencia aceptada de su fixture, porque registrar la aceptación real sigue pendiente. Las identidades DEMO tienen IDs propios y conservan los responsables de órdenes existentes.

Comercial proporciona la referencia aceptada persistida. `orders-service` valida su saldo y genera la orden. `schedule-service` vincula operaciones, máquinas y operarios elegibles de su empresa. Preparación técnica mantiene la referencia del plano vigente; Planta publica un enlace contextual a ese plano y consume solo asignaciones propias. `progress-service` y `operation-events-service` guardan eventos y cantidades de la misma operación. La última operación determina las piezas procesadas de la orden.

`materials-service` guarda consumos por ID de orden. `quality-service` usa el cierre de la operación final y ese saldo para inspeccionar y liberar lotes. Recepción descuenta de la liberación persistida. `dashboard-service` y `trazabilidad-service` proyectan los mismos registros según alcance y capacidades. Las vistas operativas consultan JSON. El recorrido explicativo, Posventa de muestra y los adaptadores de prueba conservan sus propios datos sintéticos. EMITE y Mastercam permanecen fuera del flujo integrado.

## Fronteras de integración

| Sistema | Observado | MVP y siguiente decisión |
| --- | --- | --- |
| EMITE | Pantallas de clientes, productos, cotizaciones y órdenes de venta. | Referencia manual sintética con origen y aceptación. Confirmar capacidades y mecanismos de intercambio antes de diseñar conector o ampliar comercial. |
| Mastercam | Preparación o programación CNC. | El MVP fija revisiones de PDF por operación. Confirmar los formatos de exportación, el control de revisiones y la distribución de HU18. Las cantidades fabricadas provienen de planta. |
| Excel | Hojas usadas en ciertas actividades. | Importación de consumos con mapeo y plantillas DEMO. Obtener archivos anonimizados y acuerdos de mapeo antes de adoptar formatos de HANEX. |
| Huellero | Dispositivo de asistencia en implementación con programa propio. | Validación posterior de exportación de marcaciones y acceso. Cualquier uso biométrico, geolocalización o nómina requiere requisitos específicos antes de diseñarse. |

Infraestructura traduce entradas a comandos del dominio. Para importación, validar por fila y mostrar errores en vista previa. Confirmar el conjunto válido con su huella y clave de idempotencia en transacción; si cambia el origen o alguna fila es inválida, conservar el estado anterior. Vincular registros por origen, ámbito y referencia externa normalizada. Las integraciones del MVP se prueban con adaptadores sintéticos, sin credenciales empresariales.

## Adaptadores del MVP

El primer importador admite CSV UTF-8 separado por comas y la primera hoja de XLSX. El esquema DEMO usa origen, orden, materialId, unidad, fecha y cantidad. Admite 1 MB y hasta 500 filas de datos. El navegador envía correspondencia y huella al confirmar, y el servidor vuelve a validar permisos, alcance y filas. Los demás procesos requieren un contrato de columnas propio y un adaptador que use los comandos de su módulo.

Asistencia usa marcaciones sintéticas, correcciones justificadas y tarifas ilustrativas. El contrato AttendanceSource prevé un exportador autorizado. Falta confirmar marca, modelo, software, formatos, fuente oficial, tratamiento de turnos y criterios de pago.

Preparación Técnica referencia el PDF confirmado que ya existe en Catálogo. Falta confirmar versión de Mastercam, exportaciones, ubicación de archivos y procedimiento real de Aldair. La preparación documental queda separada de cronómetro, mecanizado y avances.
