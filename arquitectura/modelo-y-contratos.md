# Modelo conceptual y contratos de SYCLOX

Este documento define los datos que cada módulo mantiene y los cruces que A y B deben acordar antes de implementar persistencia. Los nombres son lógicos. El esquema físico se define con la base de datos y el adaptador de autenticación acordados.

## Relaciones y responsables

Una solicitud puede dar origen a una cotización. Cada cotización tiene versiones y cada decisión comercial se vincula a una versión. Un pedido aceptado inicia la fabricación. La orden reúne sus operaciones, avances, consumos e inspecciones. La entrega identifica la pieza o el lote que podrá recibir reportes y evaluaciones de campo.

| Módulo dueño | Datos principales | Comparte con otros módulos |
| --- | --- | --- |
| Identidad | Usuario, empresa, membresía, rol, permiso, sesión | Actor habilitado, ámbito interno o cliente, permisos y empresa autenticada. |
| Catálogo | Componente, parte, material, geometría, proceso, revisión vigente y documento | ID de componente, número de parte, atributos para consulta y referencia autorizada al plano. |
| Comercial | Solicitud, cotización, versión, costo y supuestos, decisión, publicación | ID de solicitud, versión aprobada y publicación explícita. Devuelve al portal una vista de importe, estado y fecha aprobada. |
| Producción | Pedido aceptado como referencia, orden, operación, asignación, avance y ajuste | ID de orden, IDs de componente y empresa, estado de orden, cantidad programada y saldo. |
| Materiales | Movimiento de consumo, unidad y ajuste | Totales por orden, material y unidad. Conserva responsable y valor corregido. |
| Calidad | Inspección, certificado, no conformidad, regularización | Condición de liberación y eventos autorizados de calidad. |
| Posventa | Entrega referenciada, reporte, evidencia, evaluación y recomendación | Origen del reporte y conclusión separada, vínculo a pieza, lote o pedido. |
| Portal | Vistas de solicitudes, propuestas publicadas, pedidos y reportes propios | Entrega campos específicos del cliente a partir de los módulos dueños. |

Antes de la primera migración, A y B confirman la cantidad de empresas permitidas por cuenta, el alcance de unicidad del número de parte, si cada orden tiene uno o varios ítems, y la forma de vincular pieza o lote a la entrega. El caso inicial propuesto usa una empresa activa para una sesión cliente y deniega acceso si el vínculo requerido falta.

## Consulta, escritura y sesión

- Usar componentes de servidor para las consultas y componentes de cliente para interacción. La carpeta `app` organiza URLs y layouts. Las reglas de negocio viven en `src/modules/<modulo>`. Al incorporar persistencia, `src/server` alberga conexión, sesión, autorización y entrega de adjuntos con importación exclusiva del servidor.
- Resolver el actor y el ámbito desde la sesión verificada en cada consulta y mutación protegida. Validar usuario activo, expiración o revocación, permiso específico y propiedad o acceso concedido al recurso. El servidor deriva la empresa de la sesión. Las rutas y el menú solo organizan la experiencia.
- Validar antes de guardar. Devolver salidas acotadas para cada pantalla y errores consistentes de campo, acceso, conflicto o recurso no disponible. Mostrar un mensaje genérico para credenciales incorrectas. La recuperación de acceso tiene diseño inicial y su alcance de correos o soporte sigue por acordar.
- Proteger planos y certificados con almacenamiento privado y descarga autorizada en servidor. Aplicar límites y tipos permitidos en servidor, confirmar contenido, y mantener el origen del archivo y quién lo registró. Los archivos de `public/media/stitch` son ilustraciones de la interfaz.
- Mantener datos privados fuera de cachés compartidas. Cuando exista un service worker, su caché debe limitarse a recursos estáticos públicos aprobados. Permisos, precios, planos y registros operativos requieren conexión y acceso actualizado.

## Reglas que los módulos comparten

| Regla | Implementación prevista y prueba decisiva |
| --- | --- |
| HU13 · Aislamiento | En cada caso de uso, resolver empresa y permiso antes de usar el identificador recibido. Probar cuenta activa, inactiva, credencial errónea, cierre, vencimiento y acceso cruzado para dos empresas en listas, detalle, acciones y archivos. |
| HU01–02 · Plano y catálogo | Guardar atributos obligatorios y referencia al plano vigente. Validar parte duplicada, filtros sin resultados, ficha sin historial y restricción del archivo aunque la ficha sea visible. |
| HU03 y HU11 · Aprobación humana | Versionar entradas, cantidades, costos, supuestos, margen y fecha. Registrar aprobador, decisión, fecha y motivo. Publicar una versión exacta y solo cuando sus datos críticos estén revisados. Editar genera una versión pendiente. Probar cálculo, advertencias, cambios tras aprobación y acciones por roles distintos. |
| HU04–06 · Fabricación | Crear orden a partir de pedido aceptado. Programar recursos manualmente y mostrar conflicto. Registrar máquina, tiempo, cantidad y responsable. Verificar estado y saldo en la misma transacción del avance, bloquear a un operario no asignado y garantizar que un reenvío no duplique el registro. |
| HU07–08 · Entrega y consumos | Una no conformidad bloquea la liberación hasta regularización autorizada. Registrar unidades y cantidades válidas por orden vigente. Las correcciones conservan el valor anterior, el motivo y el autor. |
| HU09–10 y HU12 · Posventa | El dato desconocido queda como no informado. Guardar fuente, vínculo y evidencia opcional. La evaluación y recomendación se registran aparte. Probar reporte sin horas, envío repetido, evidencia insuficiente y rechazo con historial. |
| HU14–15 · Portal | Solicitud y pedido pertenecen a la empresa de la sesión. Cotización visible solo si está aprobada y publicada. Excluir costos internos, márgenes y operaciones internas del objeto enviado al navegador. Sin fecha aprobada se muestra Pendiente de confirmación. |

En la fase funcional, aplicar transacciones y restricciones de unicidad a identificadores, cambios de versión y mutaciones que afecten saldo o estado. Asociar una clave de idempotencia a envíos repetibles y preservar trazabilidad en correcciones. La selección de PostgreSQL, Prisma y Better Auth sigue pendiente. En el prototipo los objetos de ejemplo del portal se definen por separado de los registros internos para anticipar el contrato de salida.
