# Procesos e integraciones

## AS-IS observado

Se recibe un requerimiento, se prepara documentación y se programa o prepara mecanizado CNC. Los operarios reciben instrucciones y cantidades impresas. Las piezas pasan por máquinas u operaciones y luego por acabado y verificación dimensional. Las piezas verificadas se entregan internamente a Elsi Camarena. Falta confirmar si existe un registro digital sistemático de eventos, tiempos y cantidades parciales.

## TO-BE propuesto

1. Planeamiento selecciona referencia aceptada e ítem autorizado y crea una orden.
2. Programa operaciones, asigna recursos y vincula la revisión técnica cuando se confirme su uso.
3. El operario registra eventos de ejecución y cantidades dentro de su asignación.
4. Calidad verifica medidas y libera cantidad conforme por lote. Materiales puede registrar consumos en paralelo.
5. Recepción confirma piezas liberadas. Planeamiento y Dirección consultan avance, saldo y bloqueos. La entrega externa requiere su propio registro.

## Fronteras de integración

| Sistema | Observado | MVP y siguiente decisión |
| --- | --- | --- |
| EMITE | Pantallas de clientes, productos, cotizaciones y órdenes de venta. | Referencia manual sintética con origen y aceptación. Confirmar capacidades y mecanismos de intercambio antes de diseñar conector o ampliar comercial. |
| Mastercam | Preparación o programación CNC. | Referencia a revisión de instrucción por operación si se ratifica HU18. Confirmar formatos, control de revisiones y distribución. Las cantidades fabricadas provienen de planta. |
| Excel | Hojas usadas en ciertas actividades. | Adaptador de prueba con esquema propio y explícitamente sintético. Obtener archivos anonimizados y acuerdos de mapeo antes de aceptar formatos de HANEX. |
| Huellero | Dispositivo de asistencia en implementación con programa propio. | Validación posterior de exportación de marcaciones y acceso. Cualquier uso biométrico, geolocalización o nómina requiere requisitos específicos antes de diseñarse. |

Infraestructura traduce entradas a comandos del dominio. Para importación, validar por fila y mostrar errores en vista previa. Confirmar el conjunto válido con su huella y clave de idempotencia en transacción; si cambia el origen o alguna fila es inválida, conservar el estado anterior. Vincular registros por origen, ámbito y referencia externa normalizada. Las integraciones del MVP se prueban con adaptadores sintéticos, sin credenciales empresariales.
