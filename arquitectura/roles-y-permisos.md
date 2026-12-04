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

Un usuario puede tener varios roles. Unir permisos únicamente dentro del ámbito y alcance donde se concedieron. Validar sesión, capacidad y recurso en cada lectura o comando y cada descarga. Denegar por defecto. Construir navegación desde las capacidades efectivas de la sesión, y repetir el control en servidor aunque se conozca una URL. La demo actual muestra rutas de muestra abiertas sin autenticación.

## Personas observadas y funciones por confirmar

- Javier Ortega participa en prioridades, coordinación y decisiones de Dirección. El acceso operativo amplio está sujeto a autorización.
- Karen Morales, identificada como PLANER, participa en materiales. Confirmar facultades de programación y asignación.
- Aldair participa en mecanizado y preparación con Mastercam. Confirmar cargo y permisos.
- Elsi Camarena participa en compras, cotizaciones, coordinación de cantidades y recepción de piezas. Confirmar quién registra recepciones y quién las corrige.
- Cesia realiza actividades de logística, proveedores y comerciales. Confirmar puesto y alcance.
- Jhuliana Morales participa en actividades administrativas, contables y financieras.
- Los trabajadores de mecanizado usarían asignaciones propias. La función de acabado y verificación observada requiere confirmar responsabilidades y facultad de liberar.

Los perfiles se conceden mediante configuración autorizada. Las designaciones Scrum se deciden por separado.
