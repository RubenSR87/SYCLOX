# Plan maestro de implementación de SYCLOX

SYCLOX es la base de la plataforma modular interna de HANEX S.A.C., fabricante peruano de metalmecánica y mecanizado de precisión. El MVP prevé conectar producción, trazabilidad y decisiones de Planeamiento y Dirección mediante registros sintéticos persistentes.

## Empezar por una entrega

1. Seleccionar la ficha en el [plan de A](plan-desarrollador-a.md) o el [plan de B](plan-desarrollador-b.md). Buscar su ID en el [contrato HTTP](api-v1.md) y su historia en el [backlog](product-backlog.md).
2. Integrar primero el contrato del productor. Mientras llega su implementación, usar datos sintéticos y dependencias inyectadas.
3. Reutilizar vistas y casos de uso. Ejecutar lint, tipos, compilación y los casos de la ficha. Entregar evidencia y señalar dependencias concretas pendientes.

## Punto de partida del repositorio

Next.js App Router, React, TypeScript, manifiesto PWA, componentes de Stitch y paleta HANEX disponibles. El [mapa de vistas](mapa-vistas.md) distingue rutas navegables de entregas funcionales. El acceso, formularios, filtros y paneles trabajan con muestras o estado local. El recorrido sintético de producción es de solo lectura y consulta datos definidos en código. Persistencia relacional, autorización de servidor y endpoints son entregas del plan.

## Orden de entrega y dependencias

| Sprint | A · interfaz e integración | B · contratos, dominio y persistencia | Evidencia de revisión |
| --- | --- | --- | --- |
| 1 · Base operativa | A1-01 y A1-02 · 25 h | B1-01 y B1-02 · 34 h | Crear y consultar orden desde referencia sintética. Denegar escritura sin capacidad y lectura fuera de alcance. |
| 2 · Programación y ejecución | A2-01 y A2-02 · 28 h | B2-01 y B2-02 · 27 h | Asignar dos operaciones, registrar una pausa y un avance, y ver el saldo desde Planeamiento. |
| 3 · Calidad y recepción | A3-01 y A3-02 · 26 h | B3-01 y B3-02 · 29 h | Inspeccionar, registrar consumo y recibir solo cantidad liberada. |
| 4 · Indicadores y validación | A4-01 y A4-02 · 27 h | B4-01 y B4-02 · 22 h | Recorrer el flujo con datos persistentes tras reinicio, roles separados e importación sintética validada. |

Estimación base: **A 106 h y B 112 h**, frente a 87 h y 111 h. A asume los adaptadores de prueba, las comprobaciones de cada pantalla y la aceptación de navegador con datos persistentes. B concentra pruebas de dominio, autorización y transacciones. Se amplía B1-01 de 14 a 20 h y B3-01 de 17 a 19 h. Se acota la importación a un único esquema sintético y se reutiliza la cobertura de cada ficha en la prueba integral. Las horas son de trabajo técnico; comprobar capacidad antes de comprometer fechas.

El camino crítico pasa por sesión y órdenes en S1, seguido de ejecución y calidad/recepción en S2–S3. B puede construir órdenes con actor inyectado mientras se resuelve identidad. Si la prueba de infraestructura excede sus 5 h, registrar la decisión pendiente, continuar con el adaptador de prueba y reestimar la integración real. En S3, Materiales puede avanzar desde la orden y entregar su consulta a la cronología cuando esté lista. HU18 queda fuera de la estimación y de la aceptación.

## Acuerdo de integración

- Al inicio de cada ficha, A declara el puerto consumidor TypeScript en su módulo de interfaz tomando las entradas, proyecciones y errores del [contrato HTTP](api-v1.md). B revisa la firma al acordar el corte y aporta su implementación de servidor. A puede escribir el adaptador sintético y avanzar con los escenarios de su ficha mientras B desarrolla. Cualquier cambio de firma se acuerda y se verifica en ambos adaptadores antes de conectar.
- A edita páginas, layouts, vistas, puertos de interfaz, adaptadores de prueba y pruebas de navegador. B edita casos de uso, handlers, infraestructura, adaptadores de servidor, seed y pruebas de servidor. En módulos compartidos se asignan archivos distintos. A2-01 y A2-02 comparten `production-views.tsx`: A los integra en ese orden. El cableado de la página es de A. B mantiene las migraciones en secuencia.
- El adaptador sintético devuelve los mismos resultados tipados de éxito y error que el real. Inyectarlo en pruebas de interfaz. En la implementación conectada, la sesión, el permiso y el alcance se resuelven en servidor. El recorrido público de muestra sigue independiente de la autenticación y del almacenamiento.
- En cada sprint, A reproduce el caso permitido y el error visible. B deja evidencia de estado persistido, errores y reglas de escritura. S4 verifica el flujo completo con la misma semilla. Registrar resultado, entorno y caso reproducible.

Scrum propone una revisión con HANEX al cierre de cada sprint y una retrospectiva del equipo. La designación de Product Owner, Scrum Master y participantes corresponde a una decisión expresa. Dirección puede validar prioridades y los referentes operativos pueden revisar sus flujos.

## Decisiones que afectan al código

La revisión A1-01/B1-01 y las fichas operativas separan lectura general, asignación propia y acceso sectorial en el entorno DEMO. El [handoff](handoff-desarrollador-a.md) recoge pruebas y decisiones pendientes. Se mantienen pendientes la ratificación por HANEX, HU18 y la integración relacional en la aplicación.

La [entrega de producción de B](b-produccion.md) registra la integración HTTP, las reglas que requieren ratificación y el piloto PostgreSQL de las fichas B1-02 a B3-02.

| Pendiente | Quién valida y cuándo | Trabajo habilitado |
| --- | --- | --- |
| Entorno PostgreSQL, validación de Prisma y política de acceso y recuperación | B necesita una instancia local desechable para [el piloto B1-01](b1-01-identidad.md). HANEX confirma entorno y política. | Identidad por JSON con actores sintéticos. B1-02 puede avanzar con actor inyectado y requiere el adaptador relacional validado para sus pruebas de concurrencia persistente. |
| Facultades de Dirección, Planeamiento, Producción, Preparación técnica, Calidad, Materiales, Comercial y Administración | HANEX antes de cuentas internas reales | Matriz provisional y casos de denegación. |
| Origen autorizado, cantidad por ítem, unidades, identificadores y unicidad de parte | Comercial y Planeamiento antes de pilotear B1-02 | Referencia manual aceptada y 50 piezas sintéticas. |
| Turnos, solapes, operaciones paralelas, retrabajo, tiempos y correcciones | Planeamiento y Producción antes de pilotear B2-02 | Secuencia lineal, sin solapes y con avance parcial. |
| Medidas, tolerancias, certificados, trazabilidad, recepción parcial y responsable | Calidad, Planeamiento y Administración antes de pilotear B3-01 | Liberación por inspección y lote sintético; recepción separada de entrega. |
| Instrucciones específicas por operación (HU18) | HANEX confirma si difieren de la ficha general y quién aprueba revisiones | HU05 se entrega sin vínculos técnicos. Reestimar HU18 si se confirma. |
| Archivos privados, retención y formatos de proveedores | HANEX antes de adjuntos reales e integraciones | Metadatos y esquemas de demostración. |

## Fuentes del alcance

Identificador de producto: SYCLOX. Organización: HANEX S.A.C. El plan previo cita FGAP040, FGAP080, FGAP100 (1) y FGAP120 (1). Sus originales no están disponibles en el repositorio. Las HU se reconstruyen de los contratos y vistas versionados y de la descripción de proceso entregada. El [backlog](product-backlog.md), la [matriz](roles-y-permisos.md) y los [procesos e integraciones](procesos-e-integraciones.md) registran la propuesta vigente.
