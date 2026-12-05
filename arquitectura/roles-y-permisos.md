# Matriz provisional de roles y permisos

HANEX debe aprobar las concesiones antes de activar cuentas reales. Cada fila expresa capacidades propuestas para perfiles funcionales, con sus restricciones. Los códigos concretos están en la [API](api-v1.md).

| Perfil | Consultar | Crear o modificar | Aprobar / registrar / administrar |
| --- | --- | --- | --- |
| Dirección | Resumen, órdenes y trazabilidad del ámbito asignado | Sin concesión inicial | Decisiones comerciales futuras con permiso explícito. |
| Planeamiento | Órdenes, referencias aceptadas, disponibilidad y resumen | Crear y editar orden pendiente, asignar máquina y operario | Ajuste de avance o excepción de solape sujetos a aprobación. |
| Producción | Asignaciones propias, saldo e instrucciones autorizadas | Sin edición de orden o programación | Registrar eventos y avance en asignación vigente. |
| Preparación técnica | Catálogo y vínculos de operaciones autorizadas | Editar fichas o vincular revisiones si se ratifica HU18 | Publicar revisión técnica con permiso diferenciado. |
| Calidad | Inspecciones y trazabilidad de órdenes autorizadas | Crear inspección y adjuntar evidencia privada | Liberar cantidades y regularizar con permisos distintos. |
| Materiales | Consumos por orden en su ámbito | Registrar consumo | Ajustar con permiso explícito y motivo. |
| Comercial | Referencias, catálogo básico y datos comerciales autorizados | Registrar referencias aceptadas si se habilita captura manual | Decidir y publicar ofertas requerirían permisos distintos y validación de EMITE. |
| Administración | Recepciones y datos administrativos autorizados | Crear recepción en lotes liberados si se confirma el responsable | Administrar cuentas y roles solo con concesión independiente y auditoría. |
| Cliente · posterior | Solicitudes, ofertas publicadas, pedidos y reportes de su empresa activa | Crear solicitud y reporte propios | Ningún permiso operativo interno. |

Un usuario puede tener varios roles en su propio ámbito y con un alcance de empresas común. Los permisos denegados prevalecen. La navegación usa las capacidades de la sesión. El servidor verifica también recurso, empresa y asignación. Los roles DEMO están restringidos a la empresa sintética A y requieren sesión.

## Matriz anterior y matriz implementada en DEMO

Antes existían un administrador técnico amplio, una cuenta de consulta, un revisor, un cliente y un operario con acceso adicional a órdenes, catálogo, planos generales, programación de lectura, dashboard, calidad y materiales. Ahora la cuenta técnica amplia y las cuentas de consulta y revisión se conservan para regresión. El operario recibe exclusivamente las seis capacidades de Planta de la tabla. La matriz funcional es una propuesta comprobable con datos sintéticos y espera ratificación para uso empresarial.

| Perfil anterior | Cambio de acceso |
| --- | --- |
| `admin_interno` | Conserva capacidades técnicas de regresión. Solo el caso técnico DEMO identificado conserva compatibilidad con el alcance global heredado. |
| `consulta_tecnica_sin_planos` | Conserva catálogo sin planos, órdenes, programación de lectura, dashboard y consulta comercial en su empresa concedida. |
| `operario_planta` | Pierde catálogo, planos generales, órdenes generales, programación, dashboard, calidad y materiales. Mantiene Planta, el reloj, los avances y agrega plano contextual. |
| `revisor_comercial` | Conserva consulta y revisión comercial. La cuenta técnica DEMO tiene las dos empresas sintéticas explícitas. |
| `cliente_portal` | Conserva las acciones del portal circunscritas a la membresía activa. |

| Perfil | Capacidades exactas | Centro de módulos |
| --- | --- | --- |
| `direccion` | `produccion.resumen.leer`, `trazabilidad.leer`, `ordenes.leer` | Gerencia, órdenes de consulta y recorrido sintético |
| `propietario` | `catalogo.leer`, `catalogo.planos.leer`, `ordenes.leer`, `produccion.programacion.leer`, `produccion.asignaciones.leer`, `produccion.avances.leer`, `produccion.supervision.leer`, `produccion.resumen.leer`, `produccion.recepciones.leer`, `calidad.inspecciones.leer`, `calidad.certificados.leer`, `trazabilidad.leer`, `materiales.consumos.leer`, `comercial.solicitudes.leer`, `cotizaciones.leer`, `cotizaciones.revisar`, `posventa.reportes.leer`, `posventa.evaluaciones.leer`, `identidad.usuarios.leer`, `identidad.roles.administrar` | Todos los módulos internos existentes, con dashboard ejecutivo y gestión restringida de roles adicionales |
| `planeamiento_pcp` | `ordenes.leer`, `ordenes.crear`, `ordenes.editar`, `produccion.programacion.leer`, `produccion.programar` | Planeamiento y recorrido sintético |
| `preparacion_tecnica` | `catalogo.leer`, `catalogo.planos.leer`, `catalogo.crear` | Preparación técnica. «Nuevo componente» abre el formulario DEMO sin guardado. |
| `operario_planta` | `catalogo.planos.asignados.leer`, `ordenes.asignadas.leer`, `produccion.asignaciones.leer`, `produccion.avances.leer`, `produccion.avances.crear`, `produccion.eventos.crear` | Planta |
| `calidad` | `calidad.inspecciones.leer`, `calidad.inspecciones.crear`, `calidad.certificados.leer`, `calidad.certificados.editar`, `calidad.liberar`, `trazabilidad.leer` | Calidad |
| `materiales_logistica` | `materiales.consumos.leer`, `materiales.consumos.crear`, `produccion.recepciones.leer`, `produccion.recepciones.crear` | Materiales y Recepción interna |
| `comercial` | `comercial.solicitudes.leer`, `comercial.solicitudes.crear`, `cotizaciones.leer`, `cotizaciones.editar`, `cotizaciones.enviar_revision` | Comercial |
| `materiales_consulta` | `materiales.consumos.leer` | Materiales en consulta |
| `comercial_consulta` | `comercial.solicitudes.leer`, `cotizaciones.leer` | Comercial en consulta |
| `administracion` | `finanzas.demo.leer` | Administración y Finanzas en consulta DEMO |
| `cliente_portal` | `portal.solicitudes.leer`, `portal.solicitudes.crear`, `portal.cotizaciones.leer`, `portal.pedidos.leer`, `portal.reportes.leer`, `portal.reportes.crear` | Portal de la empresa activa |

Los perfiles técnicos preexistentes conservan sus capacidades exactas en [permissions.ts](../src/server/auth/permissions.ts). Las mismas reglas de visibilidad se usan en centro, navegación y acceso a página. Los roles funcionales carecen inicialmente de excepciones de solape, ajuste de avances y consumos, regularización de calidad, aprobación/publicación comercial y administración.

## Personas observadas y funciones por confirmar

Propietario también recibe `finanzas.demo.leer`. La consulta financiera es independiente de `identidad.usuarios.leer` e `identidad.roles.administrar`. Jhuliana carece de ambas capacidades técnicas.

### Cuentas nominativas de demostración

| Persona DEMO | Correo ficticio | Perfil base | Facultades pendientes |
| --- | --- | --- | --- |
| Karen Morales Urbano | `demo.karen@hanex.example` | `planeamiento_pcp` + `materiales_consulta` | Ajustes e inventario |
| Elsi Camarena | `demo.elsi@hanex.example` | `materiales_logistica` + `comercial_consulta` | Compras, edición de cotizaciones, ajustes de consumo y corrección de recepciones |
| Aldair | `demo.aldair@hanex.example` | `preparacion_tecnica` + `operario_planta` | Instrucciones HU18 y gestión de programas Mastercam |
| Javier Ortega Soto | `demo.javier@hanex.example` | `propietario` | Aprobación y publicación comercial, cambios de prioridad y alcance empresarial definitivo |
| Cesia | `demo.cesia@hanex.example` | `comercial` + `materiales_consulta` | Proveedores, logística de escritura, marketing y catálogo comercial |
| Jhuliana Morales Urbano | `demo.jhuliana@hanex.example` | `administracion` | Capacidades administrativas, contables, financieras y de gestión de cuentas |

El alcance nominativo es la empresa A, excepto Propietario DEMO, que usa alcance explícito sobre las empresas activas de la demo. El acceso transversal autoriza consulta. La delegación permite cambiar únicamente roles adicionales del catálogo interno limitado. La cuenta propia, las cuentas privilegiadas, los clientes y las cuentas fuera de alcance quedan excluidas. Cada cambio registra actor, cuenta, roles anteriores y nuevos, motivo, versión y fecha. Las aprobaciones comerciales definitivas, las modificaciones de calidad, el ajuste de historiales y la eliminación de evidencia requieren decisiones y procedimientos separados.

- Javier Ortega Soto es propietario y director general. Recibe componentes, prioriza producción, coordina trabajos, cobra clientes, paga proveedores y participa en despachos.
- Karen Morales Urbano lidera PLANER/PCP. Planea, programa, da seguimiento y participa en materiales.
- Aldair trabaja en máquina, mecanizado, modelamiento y programación técnica mediante Mastercam.
- Elsi Camarena es asistente administrativa. Participa en compras, cotizaciones, coordinación de cantidades, materiales y recepción de piezas terminadas.
- Cesia realiza actividades de logística, proveedores, ventas, marketing y catálogos comerciales.
- Jhuliana Morales Urbano participa en contabilidad, administración financiera, pagos, cobros y créditos.
- Los trabajadores de mecanizado usarían asignaciones propias. La función de acabado y verificación observada requiere confirmar responsabilidades y facultad de liberar.

Los perfiles se conceden mediante configuración autorizada. Las designaciones Scrum se deciden por separado.

## Permisos de asistencia e integración

| Permiso | Alcance |
| --- | --- |
| `asistencia.demo.revisar` | Administración financiera revisa marcaciones y simula aprobación. Dirección consulta el flujo DEMO. |
| `materiales.importar` | Materiales/Logística importa consumos de órdenes a su alcance. |
| `produccion.instrucciones.leer` | Preparación, Planeamiento y Dirección consultan órdenes y revisiones dentro de su ámbito. |
| `produccion.instrucciones.editar` | Preparación registra y envía revisiones. |
| `produccion.instrucciones.vincular` | Planeamiento aprueba y fija la revisión. El operario asignado descarga el PDF fijado con su permiso de planos por asignación. |
