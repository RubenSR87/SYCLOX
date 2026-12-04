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
| `planeamiento_pcp` | `ordenes.leer`, `ordenes.crear`, `ordenes.editar`, `produccion.programacion.leer`, `produccion.programar` | Planeamiento y recorrido sintético |
| `preparacion_tecnica` | `catalogo.leer`, `catalogo.planos.leer` | Preparación técnica |
| `operario_planta` | `catalogo.planos.asignados.leer`, `ordenes.asignadas.leer`, `produccion.asignaciones.leer`, `produccion.avances.leer`, `produccion.avances.crear`, `produccion.eventos.crear` | Planta |
| `calidad` | `calidad.inspecciones.leer`, `calidad.inspecciones.crear`, `calidad.certificados.leer`, `calidad.certificados.editar`, `calidad.liberar`, `trazabilidad.leer` | Calidad |
| `materiales_logistica` | `materiales.consumos.leer`, `materiales.consumos.crear`, `produccion.recepciones.leer`, `produccion.recepciones.crear` | Materiales y Recepción interna |
| `comercial` | `comercial.solicitudes.leer`, `cotizaciones.leer`, `cotizaciones.editar`, `cotizaciones.enviar_revision` | Comercial |
| `administracion` | Concesiones operativas vacías hasta ratificación. La capacidad independiente existente es `identidad.roles.administrar`. | Centro de módulos sin accesos sectoriales |
| `cliente_portal` | `portal.solicitudes.leer`, `portal.solicitudes.crear`, `portal.cotizaciones.leer`, `portal.pedidos.leer`, `portal.reportes.leer`, `portal.reportes.crear` | Portal de la empresa activa |

Los perfiles técnicos preexistentes conservan sus capacidades exactas en [permissions.ts](../src/server/auth/permissions.ts). Las mismas reglas de visibilidad se usan en centro, navegación y acceso a página. Los roles funcionales carecen inicialmente de excepciones de solape, ajuste de avances y consumos, regularización de calidad, aprobación/publicación comercial y administración.

## Personas observadas y funciones por confirmar

- Javier Ortega participa en prioridades, coordinación y decisiones de Dirección. El acceso operativo amplio está sujeto a autorización.
- Karen Morales, identificada como PLANER, participa en materiales. Confirmar facultades de programación y asignación.
- Aldair participa en mecanizado y preparación con Mastercam. Confirmar cargo y permisos.
- Elsi Camarena participa en compras, cotizaciones, coordinación de cantidades y recepción de piezas. Confirmar quién registra recepciones y quién las corrige.
- Cesia realiza actividades de logística, proveedores y comerciales. Confirmar puesto y alcance.
- Jhuliana Morales participa en actividades administrativas, contables y financieras.
- Los trabajadores de mecanizado usarían asignaciones propias. La función de acabado y verificación observada requiere confirmar responsabilidades y facultad de liberar.

Los perfiles se conceden mediante configuración autorizada. Las designaciones Scrum se deciden por separado.
