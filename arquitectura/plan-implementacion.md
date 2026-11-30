# Plan de implementación de SYCLOX

**Base del 30 de noviembre de 2026.** El repositorio contiene un monolito modular con Next.js App Router y TypeScript. Ya se pueden recorrer los módulos en escritorio y móvil y revisar tres vistas adaptadas del prototipo de Stitch. La implementación funcional avanza por historia de usuario manteniendo una sola aplicación, con reglas y datos en el servidor.

## Decisiones y punto de partida

| Decisión | Estado | Aplicación |
| --- | --- | --- |
| Next.js como framework principal | Acordado | Una aplicación para interfaz y servidor. App Router y TypeScript ya configurados. |
| Identidad visual de HANEX | Aplicada en la base | Amarillo #F5C400, negro, blanco, Inter y JetBrains Mono. Fotos ilustrativas y plano de Stitch incluidos como recursos locales. |
| PostgreSQL, Prisma y Better Auth | Propuesta previa por ratificar | El Sprint 1 adapta el modelo relacional a la biblioteca aprobada y crea las migraciones necesarias. |
| Matriz de perfiles y permisos | Avance por validar | B lidera su definición. A implementa las comprobaciones en servidor con las reglas acordadas. |
| PWA | Base visual lista | Manifiesto e iconos. La prueba de instalación se hará en un entorno compatible. El alcance inicial requiere red para consultar datos privados o registrar cambios. |
| Alojamiento | Diferido | Desarrollo local reproducible con `npm ci`; decisión de infraestructura cuando el equipo la programe. |

En la demostración se pueden filtrar datos de ejemplo, consultar detalles, cambiar pestañas y ajustar el margen del cotizador. Los formularios simulan la acción y las dos zonas de navegación son públicas en local. Autenticación, autorización, almacenamiento, operaciones persistentes y archivos privados corresponden a la implementación funcional. El [mapa de vistas](mapa-vistas.md) separa rutas disponibles y estados previstos.

Para ejecutar el trabajo, consulten los planes de [Desarrollador A](plan-desarrollador-a.md) y [Desarrollador B](plan-desarrollador-b.md). El [flujo XP](flujo-xp.md) explica cómo repartir e integrar las entregas. El [contrato de API](api-v1.md) identifica el responsable, la entrada, la respuesta y la comprobación de cada endpoint.

## Secuencia y reparto entre dos desarrolladores

El cronograma FGAP080 registra cuatro sprints. El quinto bloque de este plan es una **propuesta de integración y cierre** que desarrolla el alcance solicitado sin reasignar los hitos históricos. Los repartos de los sprints 2 a 5 son propuestas de trabajo. El Sprint 1 mantiene FGAP120.

| Sprint y alcance | Desarrollador A | Desarrollador B | Resultado para revisar |
| --- | --- | --- | --- |
| **1 · Base PWA, acceso, catálogo y órdenes iniciales** | HU13 tareas 1.2–1.5. HU02 tareas 3.1–3.5. HU04 listado y filtros 4.3, y prueba integrada 4.6. **56 h documentadas.** | HU13 matriz de acceso 1.1. HU01 tareas 2.1–2.6. HU04 modelo, formulario, detalle y restricciones 4.1, 4.2, 4.4 y 4.5. **55 h documentadas.** | Cuenta habilitada entra y sale, consulta la ficha y sus documentos autorizados, y encuentra una orden asociada a un pedido aceptado. |
| **2 · Cotización y continuidad de órdenes** | **HU03** cálculo preliminar, selección de antecedentes, supuestos, advertencias, borrador y versiones. Dueño de la edición del cotizador. | **HU11** revisión de precio y fecha, aprobación por versión, observación, rechazo y publicación autorizada. Completa con A la continuidad de **HU04** iniciada en S1. | Flujo interno desde componente o solicitud de ejemplo hasta decisión humana y pedido aceptado asociado a una orden. La versión modificada vuelve a revisión. |
| **3 · Producción, calidad y materiales** | **HU05 y HU06** secuencia manual, avisos de conflicto, asignación, captura de avances, saldo y ajustes auditables. | **HU07 y HU08** inspecciones y certificados, bloqueo de entrega por no conformidad, consumos por orden y su trazabilidad. | Una orden programada conserva historial de avances, consumos e inspecciones. Una no conformidad impide pasar a entrega. |
| **4 · Posventa, portal y validación humana** | **HU14 y HU15** solicitudes, bandeja interna, adjuntos, estados, pedidos y vista de cotizaciones publicadas. Integra HU13 y la publicación de HU11 al portal. | **HU09, HU10 y HU12** seguimiento interno, encuestas e incidencias del cliente, validación de evidencia y recomendaciones. Integra esos resultados a la trazabilidad. | El cliente accede a su empresa, envía una solicitud y un reporte y ve estados permitidos. El especialista evalúa el reporte y conserva la fuente original. |
| **5 · Integración y cierre propuesto** | Dirige las pruebas de acceso, aislamiento entre dos empresas, navegación móvil, instalación PWA y publicación al portal. Resuelve defectos de sus módulos. | Dirige las pruebas de rastreo pedido–orden–entrega–campo, transiciones de calidad, evidencia y preparación de datos de demostración. Resuelve defectos de sus módulos. | A y B ejecutan los recorridos completos, revisan los criterios de las 15 HU y dejan registro de defectos, instalación y aceptación. |

FGAP080 sitúa S2 del 02 al 13/11/2026, S3 del 16 al 27/11/2026 y S4 del 30/11 al 11/12/2026, con revisión de S4 el 13/12/2026. Sus hitos son lanzamiento interno el 13/11, validación y entrega el 14/12 y cierre el 15/12. También muestra un fin de Sprint 1 el 30/11/2026 y una revisión el 30/10/2026. El equipo debe reconciliar esas fechas antes de reprogramar el trabajo. Las horas de la tabla provienen solo de FGAP120. La arquitectura y los sprints posteriores requieren su propia estimación.

## Archivos y límites de responsabilidad

| Área | Ubicación | Responsabilidad |
| --- | --- | --- |
| Rutas y layouts | `src/app/(acceso)`, `src/app/(interno)`, `src/app/(cliente)` | A mantiene la navegación y el acceso compartido. Cada responsable mantiene las rutas de su historia. |
| Inicio y catálogos | `src/modules/inicio`, `src/modules/catalogo` | A consulta, ficha e historial en `catalog-views.tsx`. B alta, edición y documentos desde `part-form.tsx`. Acuerdan el contrato de componente. |
| Comercial | `src/modules/comercial` | A edición y cálculo en `quote-editor.tsx` y solicitudes en `commercial-views.tsx`. B revisión y publicación en `approval-view.tsx`. Acuerdan el ID de versión y los datos de salida. |
| Producción | `src/modules/produccion` | B modelo, alta, edición y detalle inicial desde `order-views.tsx`. A listado, programación y avances en `production-views.tsx`. El dato registrado actualiza el resumen compartido de orden. |
| Calidad, materiales y posventa | `src/modules/calidad`, `src/modules/materiales`, `src/modules/posventa` | B implementa los tres módulos y acuerda con A el contrato de orden y permisos. |
| Portal | `src/modules/portal/portal-views.tsx` y `report-views.tsx` | A solicita y consulta estados e importes publicados. B conserva sus vistas y casos de uso de reporte y encuesta. |
| Servicios y UI compartida | `src/ui` y futuro `src/server` | A integra sesión y autorización. B acuerda los permisos y el alcance de archivos. Cambios al contrato, esquema y componentes base se revisan juntos. |

## Cómo integrar cada historia

1. A y B acuerdan los tipos de entrada y salida que comparten y los datos de ejemplo antes de trabajar en ramas distintas. Para empezar son suficientes el actor autorizado, componente, pedido aceptado, orden y versión de cotización. Ver [modelo y contratos](modelo-y-contratos.md).
2. Cada historia añade sus reglas y casos de uso en el módulo dueño del dato. Las páginas llaman consultas del servidor y presentan los resultados. Los formularios invocan Server Actions o Route Handlers que delegan validación y autorización al caso de uso. La capa compartida de servidor se incorpora al conectar identidad y persistencia.
3. En S1 avanzan en paralelo `feat/s1-hu13-acceso` y `feat/s1-hu01-catalogo`. A prepara listados y los prueba con el contrato de B. B modela órdenes y adjuntos con el contrato de acceso de A. Integran primero identidad y catálogo y luego el recorrido completo de órdenes.
4. En los siguientes sprints abren ramas breves por historia. Cada PR indica HU, rutas, migraciones si corresponde, pruebas y captura del resultado cuando cambie UI. La otra persona revisa el cambio. Una sola PR coordina las migraciones compartidas en cada incremento.
5. Para cerrar una historia, corren lint, tipos, build y las pruebas pertinentes del [modelo y contratos](modelo-y-contratos.md). Una vista simulada permite validar el recorrido visual. La aceptación exige comprobar el comportamiento con las reglas y datos del servidor.

## Fuentes y versiones de trabajo

- FGAP040 **Épicas del Proyecto (1)** y FGAP100 **Historias de Usuario (1)**. Se usa la versión de 15 historias con la que el equipo preparó la arquitectura.
- FGAP080 **Cronograma de Planificación de Lanzamiento (1)** para nombres, orden de sprints e hitos. FGAP120 **Estimación de Tareas del Sprint (1)** para horas y responsables de S1.
- **Arquitectura base y opciones de frameworks HANEX**, **Plan de continuación con Next.js HANEX**, **Modelo lógico de identidad y contrato de acceso HU13** y **Diseño integral HANEX referencia industrial** del trabajo previo.
- [Prototipo privado de HANEX en Stitch](https://stitch.withgoogle.com/projects/17330324507289704751).
- [Organización de rutas y módulos en Next.js](https://nextjs.org/docs/app/getting-started/project-structure), [autenticación en Next.js](https://nextjs.org/docs/app/guides/authentication) y [guía PWA de Next.js](https://nextjs.org/docs/app/guides/progressive-web-apps).
