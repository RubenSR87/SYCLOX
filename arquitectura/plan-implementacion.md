# Plan maestro de implementación de SYCLOX

SYCLOX es la PWA industrial de HANEX para gestionar componentes, cotizaciones, fabricación, calidad, materiales, posventa y el portal cliente. El objetivo inmediato es pasar de vistas navegables a entregas que lean y guarden datos reales del servidor. La base ya usa Next.js App Router y TypeScript y conserva el diseño de Stitch en el dashboard, la ficha técnica y el cotizador.

## Empezar por una entrega

1. Elegir un ID en el [plan de A](plan-desarrollador-a.md) o el [plan de B](plan-desarrollador-b.md). Cada ficha indica qué archivos tocar, qué datos necesita, qué endpoints le pertenecen y qué resultado debe demostrar.
2. Usar las reglas y ejemplos del [modelo de dominio](modelo-y-contratos.md) y buscar el mismo ID en el [contrato de API](api-v1.md) para obtener los campos y respuestas. Los tres documentos están en el repositorio. Las vistas y recursos visuales ya están en `src` y `public/media/stitch`.
3. Implementar la regla en el módulo dueño, conectarla al endpoint y luego a la pantalla existente. Al entregar, indicar qué caso se comprobó, cómo repetirlo y qué dependencia concreta sigue pendiente.

Asignación lista para copiar al agente desde un clon de SYCLOX.

> Implementa **A1-03** según `arquitectura/plan-desarrollador-a.md`. Consulta las secciones enlazadas del modelo y el contrato de API para esa entrega. Reutiliza las vistas existentes. Deja los endpoints y pantallas de la ficha funcionando con sus casos de aceptación. Entrega los archivos cambiados, comandos y resultados de verificación, y cualquier dependencia pendiente.

Cambia el ID y el archivo de A o B para asignar otra entrega. El desarrollador responsable decide cuándo integrar. Si dos fichas cambian el mismo archivo o caso de uso, integra primero la que aporta el contrato y actualiza la rama de la siguiente. Las reglas propuestas en este plan son referencias de implementación. Registra en el contrato cualquier cambio que afecte al consumidor, junto con su ajuste de código.

## Punto de partida del repositorio

| Área | Ya disponible | Entrega funcional |
| --- | --- | --- |
| Aplicación | Next.js App Router, React, TypeScript y scripts de lint, tipos y build | Casos de uso, endpoints y persistencia por historia. |
| Interfaz | Vistas de escritorio y móvil, amarillo `#F5C400`, negro, blanco, Inter y JetBrains Mono | Sustituir los datos de ejemplo y los envíos de `PreviewForm` en la ruta de cada ficha. Reutilizar composición y navegación. |
| Identidad | Formulario, mensajes visuales, layouts internos y cliente | Cuentas habilitadas, sesión, permisos por acción y aislamiento. Hoy los recorridos de la demostración abren sin cuenta. |
| PWA | Manifiesto e iconos | Verificar instalación donde el navegador lo permita y conservar acceso a datos privados únicamente en línea. |
| Integraciones | Referencias a EMITE e historial de muestra | Ingresar referencias comerciales manualmente y consultar antecedentes existentes en el sistema. El proveedor de alojamiento se decide después. |

Instalación local con Node.js según `.node-version` y `package.json`. Usar `npm ci` y `npm run dev`. Las vistas actuales y sus rutas están en el [mapa de pantallas](mapa-vistas.md). La rama funcional de cada entrega se verifica con `npm run lint`, `npm run typecheck` y `npm run build`.

## Orden de entrega y dependencias

| Tramo | Desarrollador A | Desarrollador B | Prueba que habilita el tramo siguiente |
| --- | --- | --- | --- |
| **1 · Acceso, catálogo y orden** | `A1-01`–`A1-04` · HU13 1.2–1.5, HU02 y HU04 4.3/4.6. **56 h de FGAP120.** | `B1-01`–`B1-05` · HU13 1.1, HU01 y HU04 4.1/4.2/4.4/4.5. **55 h de FGAP120.** | Cuenta activa consulta la ficha y el plano permitido. Planeamiento crea una orden desde un pedido aceptado de prueba y A la encuentra en el listado. Otra empresa queda fuera. |
| **2 · Cotización humana y pedido** | `A2-01`–`A2-03` · HU03. Cálculo, borradores, versiones y envío a revisión. | `B2-01`–`B2-03` · HU11 y continuidad de HU04. Decisión, publicación y registro de aceptación. | Versión aprobada y publicada. El pedido solo se crea después de registrar la aceptación. Editar genera otro borrador. |
| **3 · Fabricación y trazabilidad** | `A3-01`–`A3-03` · HU05 y HU06. Programación, avances y tablero. | `B3-01`–`B3-03` · HU07 y HU08. Calidad, consumos, trazabilidad y entrega. | Orden con operaciones, avances, consumos e inspección. Una no conformidad abierta impide la entrega. |
| **4 · Portal y posventa** | `A4-01`–`A4-02` · HU14 y HU15. Solicitud, bandeja comercial, cotizaciones publicadas y pedidos. | `B4-01`–`B4-03` · HU09, HU10 y HU12. Reportes internos y cliente, evaluación y recomendaciones. | Cliente consulta solo su empresa, envía solicitud e incidencia, y ve los estados permitidos. El especialista conserva el reporte original al evaluarlo. |
| **5 · Integración y cierre** | `A5-01` · Acceso, portal, publicación y PWA. | `B5-01` · Fabricación, entrega, evidencia y trazabilidad. | Recorridos completos con datos persistentes de dos empresas, evidencias y corrección de defectos para las 15 HU. |

El reparto del Sprint 1 sigue FGAP120. El resto sigue la división A/B ya usada en el repositorio. Los cuatro tramos funcionales siguen FGAP080. El quinto es la propuesta de integración y cierre del plan técnico y reutiliza los módulos de los cuatro anteriores.

## Primera asignación para esta base

| Avanzar en paralelo | Resultado que el otro desarrollador puede usar |
| --- | --- |
| A toma [A1-01](plan-desarrollador-a.md#a1-01-cuentas-y-sesión). Puede construir la resolución de sesión y sus pruebas con un proveedor de prueba inyectado mientras se ratifica la biblioteca. | Un único contexto de usuario y ámbito para páginas y casos de uso. La conexión real del formulario se integra tras ratificar la biblioteca. |
| B toma [B1-01](plan-desarrollador-b.md#b1-01-permisos-por-operación) y [B1-02](plan-desarrollador-b.md#b1-02-alta-y-edición-de-componentes). Puede implementar validación y el caso de uso de componentes con el contrato de sesión y repositorio. | Permisos por acción, datos sintéticos y contrato de componente para que A empiece la consulta. |
| A continúa con [A1-02](plan-desarrollador-a.md#a1-02-autorización-y-descarga-privada), [A1-03](plan-desarrollador-a.md#a1-03-consulta-de-catálogo-e-historial) y B con el plano y el pedido de prueba. | Acceso probado, ficha legible con los permisos correctos, y catálogo y órdenes conectados a los mismos datos del servidor. |

## Decisiones que afectan al código

| Decisión | Responsable y momento | Trabajo que puede empezar |
| --- | --- | --- |
| Base relacional, migraciones y autenticación | A propone **PostgreSQL, Prisma y Better Auth**. A y B ratifican la selección antes de instalar esos paquetes, configurar credenciales o integrar la primera migración. | Casos de uso y pruebas de identidad, catálogo y órdenes contra sus contratos. La autenticación de la aplicación requiere el proveedor real. |
| Roles y permisos | B ratifica el vínculo perfil → permiso en `B1-01`. Las entradas de la matriz revisada están marcadas como pendientes. Todo permiso de producción parte denegado hasta que quede asignado. | Comprobaciones por permiso y ámbito con cuentas sintéticas. Confirmar primero la lectura técnica, el alta de componentes y el acceso de Planeamiento. |
| Alcance del catálogo y del pedido | B confirma unicidad del número de parte y cardinalidad pedido–orden antes de la migración correspondiente. Referencia de S1 para pruebas `una parte del catálogo interno, un ítem por pedido de prueba, una orden por ese ítem`. | Diseñar la relación por ítem y validar cliente, componente y saldo. Mantener la cardinalidad como política de la operación hasta confirmar sus restricciones de base. |
| Adjuntos | A y B acuerdan el adaptador privado al integrar `A1-02` y `B1-03`. Los formatos y tamaños de desarrollo se detallan en el contrato de API. | Validación, metadatos y prueba de descarga por vínculo sin depender de alojamiento definitivo. |
| Reglas específicas de planta y campo | A confirma excepciones de programación. B confirma autorización de liberación, regularización y criterios de evidencia antes de habilitar esas acciones fuera de pruebas. | Aplicar las reglas conservadoras de cada ficha y cubrir los casos positivos con permisos explícitos de prueba. |
| Recuperación de cuenta | A confirma el canal antes de activar el envío. La pantalla actual sirve de referencia para el estado de acceso. | Inicio y cierre de sesión, vencimiento y acceso por cuenta autorizada de HU13. |

## Integración y entrega

- `src/app` organiza páginas y Route Handlers. `src/modules/<modulo>` contiene reglas, validación y proyecciones. `src/server` aloja la conexión, el contexto autorizado y los servicios compartidos que requieran el servidor. Las páginas de servidor llaman al caso de uso que usa el endpoint.
- A mantiene identidad, autorización y entrega privada de archivos. B brinda el contrato de catálogo y crea el pedido y la orden. A escribe avances, B escribe calidad, consumos y entrega. Comercial de A construye la versión y Comercial de B decide y publica. El portal de A consulta esa publicación y el módulo de B recibe los reportes.
- Cada cambio de esquema llega con su migración y datos sintéticos reproducibles. A integra la base de identidad. B integra el esquema de catálogo y orden después de esa base. Las fichas que agregan tablas extienden el esquema existente en secuencia.
- Una entrega queda lista cuando la pantalla y el endpoint usan el servidor, el caso permitido y la restricción de la ficha se pueden repetir, y pasan los tres scripts del repositorio. Si falta una integración de otro módulo, la entrega indica la ficha que la aporta y qué se verificó con datos de prueba.
- Conservar el esquema de color y los componentes del diseño. Los formularios funcionales muestran envío, confirmación real y error junto al campo. Permitir teclado y etiquetar botones con icono. Verificar los flujos nuevos en una vista móvil y una de escritorio.

## Fuentes del alcance

FGAP040 reúne siete épicas. FGAP100 (1) define las 15 historias que se reproducen como resultados y comprobaciones en los planes A y B. FGAP120 (1) fija responsable, tarea y horas del Sprint 1. FGAP080 (1) aporta el orden de los cuatro sprints de lanzamiento. Las fechas históricas y los perfiles provisionales sirven de referencia al equipo. El desarrollo de las fichas usa el contenido de este repositorio. [Prototipo de Stitch](https://stitch.withgoogle.com/projects/17330324507289704751).
