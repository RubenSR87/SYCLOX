# Mapa de vistas de SYCLOX

Los códigos conservan el inventario del diseño integral de HANEX. Las rutas muestran el punto de partida de cada vista. Algunas comparten página, pestaña o formulario. La columna de avance indica lo que se puede revisar con los datos de la demostración.

## Diseños de Stitch

| Vista | Ruta de ejemplo | Composición adaptada |
| --- | --- | --- |
| Dashboard | [`/inicio`](http://localhost:3000/inicio) | Banner de taller, matriz de planta, etapas, incidencias y órdenes. Tabla en escritorio y tarjetas en móvil. |
| Ficha técnica | [`/catalogo/NP-2048`](http://localhost:3000/catalogo/NP-2048) | Especificaciones, fotos, plano ilustrativo, documentos e historial. Dos columnas en escritorio y secciones apiladas en móvil. |
| Cotizador | [`/comercial/cotizaciones/COT-2026-0440`](http://localhost:3000/comercial/cotizaciones/COT-2026-0440) | Solicitud, antecedente, desglose, margen, total y revisión. Resumen lateral en escritorio y resumen al final en móvil. |

Fuente visual y de imágenes ilustrativas [HANEX en Stitch](https://stitch.withgoogle.com/projects/17330324507289704751). Las seis versiones se adaptan como tres vistas responsivas. Los controles son componentes React reutilizables. La carpeta `public/media/stitch` contiene las imágenes de taller, piezas y plano. Los identificadores y cifras visibles pertenecen a la demostración.

## Acceso y operación interna

| Código | Historia | Ruta o área | Avance de base |
| --- | --- | --- | --- |
| A01 | HU13, HU16 | `/acceso` · `/recuperar-acceso` | Formulario, visibilidad de contraseña y recuperación simulada. |
| A02 | HU13, HU16 | `/acceso?estado=vencida` · `/acceso?estado=sin-acceso` | Mensajes de sesión vencida y acceso no disponible. |
| I01 | Transversal | `/inicio` | Dashboard de Stitch, filtro de prioridades y enlaces. |
| C01 | HU02 | `/catalogo` | Consulta de muestra con búsqueda y filtros. |
| C02 | HU01 | `/catalogo/nuevo` · `/catalogo/[parte]/editar` | Alta y edición visual del componente. |
| C03 | HU02 | `/catalogo/[parte]` | Ficha de Stitch y fichas con menos datos. |
| C04 | HU01, HU02 | `/catalogo/[parte]?vista=documentos` y formulario de componente | Documento ilustrativo y estado pendiente. |
| C05 | HU02 | `/catalogo/[parte]?vista=historial` | Cronología de ejemplo y estado sin registros. |
| V01 | HU14, HU03 | `/comercial/solicitudes` | Bandeja comercial de ejemplo. |
| V02 | HU14, HU03 | `/comercial/solicitudes/[solicitud]` | Detalle y enlace al inicio de una cotización. |
| V03 | HU03, HU11 | `/comercial/cotizaciones` | Lista de cotizaciones internas y estado base. |
| V04 | HU03 | `/comercial/cotizaciones/nueva` | Inicio desde la ficha o una solicitud. |
| V05 | HU03 | `/comercial/cotizaciones/[cotizacion]` | Costos de muestra, supuestos y ajuste local de margen. |
| V06 | HU03, HU11 | `/comercial/cotizaciones/[cotizacion]` | Versión de ejemplo y guardado simulado. |
| V07 | HU11 | `/comercial/aprobaciones` | Bandeja y selección de versión de ejemplo. |
| V08 | HU11 | `/comercial/aprobaciones?version=1` | Formulario de decisión y fecha. |
| V09 | HU11, HU15 | `/comercial/aprobaciones?version=1` y `/portal/cotizaciones/[registro]` | Estado pendiente y vista separada de una versión publicada de muestra. |
| P01 | HU04 | `/produccion` | Filtros por etapa, fecha y prioridad con datos de ejemplo. |
| P02 | HU04 | `/produccion/nueva-orden` · `/produccion/[orden]/editar` | Alta y edición visual con referencia a pedido. |
| P03 | HU04 | `/produccion/[orden]` | Detalle, saldo y enlaces a registros asociados. |
| P04 | HU05 | `/produccion/[orden]/programacion` | Formulario manual y ejemplo de aviso por conflicto. |
| P05 | HU06 | `/produccion/planta` | Trabajo asignado y progreso de un lote de ejemplo. |
| P06 | HU06 | `/produccion/[orden]/avances` | Formulario de avance. |
| P07 | HU06 | `/produccion/[orden]/avances` | Resumen de avances y campo de motivo. Historial y ajustes persistentes pendientes. |
| M01 | HU08 | `/materiales` · `/materiales/[orden]` | Consumos de ejemplo por orden o estado vacío. |
| M02 | HU08 | `/materiales/[orden]` | Formulario de consumo y motivo de corrección. |
| Q01 | HU07 | `/calidad` | Bandeja con conformidad y no conformidad. |
| Q02 | HU07 | `/calidad/inspecciones/nueva` | Formulario de inspección y certificado. |
| Q03 | HU07 | `/calidad/[orden]` | Detalle, certificado pendiente y ejemplo de bloqueo. |
| S01 | HU09 | `/posventa` | Bandeja de reportes. |
| S02 | HU09 | `/posventa/nuevo` | Origen, vínculo, evidencia opcional y horas desconocidas. |
| S03 | HU12 | `/posventa/[reporte]` | Reporte original y formulario de evaluación. |
| S04 | HU12 | `/posventa/[reporte]` | Captura visual de recomendación; historial de evaluaciones pendiente. |

La ruta `/administracion` muestra los ámbitos de acceso como referencia para la matriz del Sprint 1.

## Navegación y alcance del MVP

| Vista | HU | Ruta | Estado |
| --- | --- | --- | --- |
| Centro de módulos | HU16 | `/modulos` | Navegación de demostración. Permisos efectivos previstos en A1-01. |
| Supervisión | HU19 | `/inicio` | Dashboard de muestra. Consulta operativa prevista en A4-01. |
| Recorrido sintético | HU04–HU07, HU17, HU19 | `/produccion/recorrido` | Proyección de solo lectura de un caso compartido. |
| Recepción interna | HU17 | futura `/produccion/[orden]/recepcion` | Pendiente de A3-01 y B3-01. |

Comercial, Posventa y Portal cliente conservan sus demostraciones. El [backlog](product-backlog.md) describe prioridades y dependencias.

## Portal cliente

| Código | Historia | Ruta o área | Avance de base |
| --- | --- | --- | --- |
| E01 | HU13, HU15 | `/portal` | Inicio separado de la operación interna. |
| E02 | HU14, HU15 | `/portal/solicitudes` | Lista de solicitudes. |
| E03 | HU14 | `/portal/solicitudes/nueva` | Captura visual y envío simulado. |
| E04 | HU14, HU15 | `/portal/solicitudes/[registro]` | Detalle, estado y cantidad de muestra. |
| E05 | HU15 | `/portal/cotizaciones` | Lista de cotización publicada de muestra. |
| E06 | HU15 | `/portal/cotizaciones/[registro]` | Importe y fecha aprobada de ejemplo. |
| E07 | HU15 | `/portal/pedidos` | Lista de pedidos de la empresa de ejemplo. |
| E08 | HU15 | `/portal/pedidos/[registro]` | Estado general y fecha por confirmar. |
| E09 | HU10 | `/portal/reportes/nuevo` | Formulario de incidencia o encuesta con evidencia opcional. |
| E10 | HU10 | `/portal/reportes` · `/portal/reportes/[reporte]` | Lista, detalle y estado de revisión de muestra. |

Las rutas de consulta y detalle de solicitudes, cotizaciones y pedidos del portal se implementan bajo `portal/[seccion]`. Las rutas de alta y de reportes tienen su propio archivo. El [plan](plan-implementacion.md) distingue la división de trabajo y el [contrato](modelo-y-contratos.md) define qué comprobar antes de conectar datos reales.
