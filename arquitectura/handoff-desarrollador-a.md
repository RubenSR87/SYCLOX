# Handoff para el desarrollador A · autorización y producción

## Incidente y decisión

La cuenta sintética de Julio Quispe mostraba Planeamiento, Calidad, Materiales, catálogo y dashboard, además de datos de órdenes fuera de su asignación. El perfil de planta tenía permisos de lectura general y el detalle de avances filtraba por orden sin filtrar sus operaciones por titular.

Se consideró ocultar enlaces, conservar `ordenes.leer` y filtrar en cada vista, o separar capacidades. Se eligió separar la consulta general, la consulta sectorial y la ejecución asignada. La interfaz y el servidor comparten el catálogo de accesos. Los servicios aplican el alcance de empresa y de recurso en cada solicitud. Esto mantiene los endpoints existentes y evita que un enlace oculto se convierta en un bypass. Dos roles de la misma persona comparten alcance de empresa; conceder alcances distintos por rol queda pendiente de modelado.

## Perfiles y funciones observadas

Jhuliana y Javier pueden consultar Administración y Finanzas en `/finanzas`. Los datos son DEMO y las tarjetas usan los mismos filtros que la tabla. La gestión técnica permanece en `/administracion` con capacidades independientes.

En Calidad, la acción «Registrar» usa `calidad.inspecciones.crear`. La ruta y el endpoint conservan la guarda de servidor. Materiales, Recepción, Comercial y Catálogo también condicionan sus acciones principales. Planta explica a Aldair cómo aparecerá una asignación. Catálogo conserva «Nuevo componente» como formulario DEMO sin guardado.

Javier figura como **Propietario / Dirección General**. Su perfil `propietario` abre los módulos internos, los indicadores de todas las empresas DEMO activas y la supervisión de operaciones sin asumir su ejecución. La bandeja de revisión consulta cotizaciones persistidas. Aprobar y publicar, modificar calidad y ajustar historiales quedan bajo facultades independientes pendientes de ratificación.

Karen combina PCP y consulta de materiales. Elsi combina materiales y recepción con consulta comercial. Aldair combina preparación técnica y ejecución sobre sus asignaciones. Cesia registra requerimientos y cotiza, con consulta logística. Jhuliana representa contabilidad y administración financiera con el perfil reservado, sin acceso técnico. Las funciones observadas y los permisos exactos están en la [matriz de roles](roles-y-permisos.md).

La [matriz exacta](roles-y-permisos.md) identifica módulos, permisos y condiciones. Dirección consulta indicadores y órdenes, PCP crea y programa, Preparación Técnica consulta catálogo, Planta ejecuta asignaciones propias, Calidad inspecciona y libera, Logística registra consumos y recepción, Comercial trabaja solicitudes y cotizaciones y Administración tiene su perfil reservado. El cliente permanece en su empresa activa.

Karen Morales Urbano participa en PCP y materiales. Elsi Camarena participa en logística, compras y recepción. Aldair prepara mecanizado con Mastercam. Javier Ortega coordina Dirección. Cesia participa en logística y comercial. Jhuliana Morales Urbano participa en administración, contabilidad y finanzas. Son funciones observadas; HANEX aún debe ratificar los responsables, los ámbitos por empresa, los roles combinados y las facultades de regularización, ajustes, publicación, excepciones y administración.

## Contratos y archivos

| Archivo o ruta | Contrato para A |
| --- | --- |
| [workspace-access.ts](../src/modules/identidad/workspace-access.ts) y [session-port.ts](../src/modules/identidad/session-port.ts) | Único mapa de rutas de interfaz. Consumir los permisos efectivos de `SesionPublica`. |
| [orders-service.ts](../src/modules/produccion/orders-service.ts) | El listado HTTP y detalle general conservan `ordenes.leer`; los loaders SSR de Calidad, Materiales y Recepción pasan su permiso sectorial explícito. |
| [progress-service.ts](../src/modules/produccion/progress-service.ts) | `AsignacionPlantaItem.planoArchivoId?` añade un enlace opcional. El agregado de avances acota operaciones, avances y máquinas a la asignación salvo supervisión autorizada. |
| [archivo HTTP](../src/app/api/v1/archivos/[archivoId]/route.ts) | `?operacionId=` solicita la descarga contextual y vuelve a verificar asignación, empresa y plano vigente. No enlazar a Catálogo desde Planta para este caso. |
| [schedule-service.ts](../src/modules/produccion/schedule-service.ts) | El selector y el comando usan la misma elegibilidad por sesión habilitada, ejecución y empresa de la orden. |
| [recepciones](../src/app/(interno)/produccion/recepciones/page.tsx) | Índice sectorial con `produccion.recepciones.leer`. Los endpoints de recepción conservan el contrato y el saldo de la liberación. |
| [rbac-demo.ts](../src/server/db/rbac-demo.ts) y [migración](../scripts/migrate-demo-rbac.mjs) | Alta de perfiles sintéticos, alcance explícito y compatibilidad con los IDs existentes. |
| [Administración](../src/app/(interno)/administracion/page.tsx) y [roles](../src/modules/identidad/role-admin-service.ts) | Gestión de roles adicionales para cuentas internas delegables. El control de versión, el motivo y la auditoría se verifican en servidor. |
| [Solicitudes comerciales](../src/app/api/v1/comercial/solicitudes/route.ts) | La captura interna requiere `comercial.solicitudes.crear`, empresa autorizada y clave idempotente. Se lee desde la misma bandeja de solicitudes. |

El centro, la barra lateral, el acceso rápido móvil, Planta y los loaders sectoriales ya están conectados. A puede mantener los formularios existentes. Al añadir controles en pantallas, usar el permiso de la acción por separado del permiso de lectura. Pendientes concretos de A son exponer la carga de certificado con el endpoint existente, revisar las acciones opcionales de los formularios según permisos y validar que los estados vacíos y las denegaciones se entiendan en móvil. Coordinar cualquier vínculo de documento fijado por operación con HU18.

## Flujo integrado y aceptación

Una referencia aceptada se convierte en una orden con ID persistido. PCP asocia operaciones a un responsable elegible. La sesión de Planta consulta y ejecuta sus operaciones. El cierre de la última operación y los avances habilitan cantidades de inspección. Materiales registra consumos contra el mismo ID de orden. Una liberación conforme habilita el saldo de recepción. Dirección ve proyecciones de esos registros dentro de su ámbito y la cronología muestra las fuentes que sus capacidades permiten leer.

1. Iniciar sesión con la cuenta técnica de planta. Verificar que solo figure Planta, que cargue su reloj, que descargue el plano contextual y que fallen la URL de una orden sin asignación, el listado general y la descarga directa sin contexto.
2. Con PCP, crear desde una referencia con saldo y programar a un operario de la misma empresa. Verificar Planta con la cuenta asignada y con una segunda cuenta.
3. Ejecutar y cerrar la última operación. Registrar consumo con Logística, inspeccionar y liberar con Calidad y recibir parcialmente con Logística. Comprobar el saldo, la cronología autorizada y la recarga.
4. Comprobar que PCP no libera, Logística no programa ni edita órdenes, Calidad no modifica cantidades productivas y el cliente A no consulta la empresa B. Probar UI y HTTP.
5. Ejecutar lint, tipos, build, `npm run test:hu16`, `node tests/verify-developer-a.mjs` y `node tests/verify-mvp-a.mjs`. Las suites usan almacenamiento aislado.

## DEMO, migración y pendientes

Las seis cuentas nominativas de la [matriz](roles-y-permisos.md#cuentas-nominativas-de-demostración) son registros separados de las cuentas técnicas `demo.<perfil>@hanex.example` y de las cuentas de Operario y Cliente. Usan perfiles funcionales, roles adicionales compatibles y un ID propio para que sesiones y registros históricos sigan mostrando sus actores originales. La sesión devuelve el nombre y los permisos efectivos con el contrato de siempre. El encabezado usa este nombre. El selector de `/acceso` separa las personas DEMO de las cuentas técnicas y solo se renderiza en desarrollo. Seleccionar una opción completa el correo y deja que la persona escriba la contraseña de prueba.

Para un JSON DEMO existente, detener la aplicación y ejecutar los pasos de [migración local](../README.md#migración-de-cuentas-demo). La vista previa distingue altas y actualizaciones. La migración conserva IDs y contraseñas al actualizar roles de las cuentas nominativas reconocidas y respeta delegaciones gestionadas. Si solo hay actualizaciones, puede aplicarse sin definir otra contraseña. Una colisión de identidad o una expansión global con concesiones personalizadas no revisadas detiene la operación. La migración conserva sesiones, órdenes y asignaciones. Para dar de alta una orden se necesita una referencia aceptada con saldo.

La aplicación usa JSON. El piloto PostgreSQL es independiente. El recorrido explicativo, las pantallas de muestra de Posventa y los adaptadores de prueba conservan datos sintéticos. Planta muestra la revisión fijada si existe y usa el plano vigente para las operaciones anteriores sin revisión asociada. EMITE, Mastercam, concesiones productivas reales y el adaptador relacional quedan pendientes.

## Handoff de Finanzas y preparación técnica

Las rutas nuevas son `/finanzas/asistencia`, `/materiales/importaciones` y `/preparacion`. Las dos últimas usan los endpoints de Materiales y Producción bajo `/api/v1`. La preparación aprobada se muestra en Planta solamente al operario asignado. La importación agrega consumos con el mismo servicio de Materiales. Ambos flujos reutilizan la sesión, el ámbito de empresa y los repositorios JSON.

Finanzas y asistencia son DEMO. Materiales procesa archivos reales en los dos formatos soportados con el esquema documentado. Las conexiones con el huellero, Mastercam, Drive y EMITE quedan pendientes de confirmar. Los estilos compartidos de tablas se ajustaron en `src/app/globals.css`.
