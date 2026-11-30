# Flujo de trabajo XP para SYCLOX

Los dos desarrolladores entregan historias completas en incrementos pequeños. Cada historia tiene un responsable y un revisor. Reserven la programación en pareja para contratos compartidos, migraciones y reglas que cruzan módulos. Es una adaptación de XP al equipo de dos personas, basada en pruebas tempranas, integración frecuente y software que se puede demostrar. [Extreme Programming en Agile Alliance](https://agilealliance.org/glossary/xp/).

## Cómo trabajar en cada entrega

1. **Acordar el objetivo al iniciar la tanda.** Abrir una tarea por historia o por entrega demostrable. Incluir HU, pantalla, endpoints, datos de ejemplo y dos resultados observables, uno permitido y uno que deba rechazarse. Si dos tareas dependen del mismo recurso, acordar sus IDs, campos, permisos y estado antes de implementar.
2. **Definir el contrato en pareja.** En una sesión breve, quien lleva la historia escribe el caso y la otra persona revisa datos, estados y límites. Cambien quién escribe durante la sesión. Los trabajos independientes continúan con datos de prueba que respetan el [contrato de API](api-v1.md).
3. **Empezar por la regla que debe pasar.** Escribir una prueba que falle para la regla principal. Implementar la validación y el caso de uso hasta que pase. Añadir el handler y conectar la pantalla existente. Revisar el caso de error y refactorizar cuando ya esté cubierto. Probar permisos, versiones, bloqueo de entrega y reintentos con datos de ambas empresas.
4. **Integrar en tandas cortas.** Trabajar desde `main` en ramas como `feat/s1-hu13-acceso` y `feat/s1-hu01-catalogo`. Mantener una entrega principal en curso por persona. Abrir una PR cuando el recorrido se pueda revisar. La otra persona ejecuta el caso compartido, revisa los cambios en contrato o esquema e integra cuando pasan las comprobaciones.
5. **Mostrar algo ejecutable.** Al final de la tanda, recorrer la pantalla con los datos acordados. Registrar las reglas verificadas, el resultado visible y los defectos que quedaron. Usar una reunión breve al inicio del día para confirmar qué se integra, de quién depende y qué caso probarán juntos.

## Orden de integración y cruces

| Sprint | Primer acuerdo entre ambos | Trabajo que avanza en paralelo | Cruce para revisar en pareja |
| --- | --- | --- | --- |
| **1** | Actor, ámbitos, permisos mínimos, componente, pedido aceptado y orden. Ratificar la base de datos y el proveedor de autenticación para iniciar las migraciones. | A conecta sesión y consultas. B valida la matriz, construye las altas y prepara el plano y pedido de prueba. | B crea una ficha y una orden. A las consulta con la cuenta autorizada. Repetir con el rol incorrecto y con otra empresa. |
| **2** | Versión, desglose, moneda, fecha propuesta, severidad de advertencias y estado de publicación. | A conecta cálculo, borradores y envío a revisión. B prepara decisión, publicación y aceptación de pedido con el contrato acordado. | A envía una versión. B la aprueba y publica. Crear otro borrador y comprobar que la publicación anterior sigue enlazada a su versión. |
| **3** | ID de orden y operación, saldo, estados de ejecución, evento de calidad e identificación de la entrega. | A implementa programación y avances. B integra inspecciones, consumos, entrega y trazabilidad. | Completar un avance. Repetir el envío. Registrar no conformidad, verificar rechazo de entrega y revisar la regularización. |
| **4** | Empresa desde sesión, campos visibles de pedido y cotización, referencia de entrega y estado de reporte. | A conecta solicitudes y seguimiento. B conecta reportes del cliente, evidencia y evaluación interna. | Una empresa solicita y reporta una entrega propia. El especialista valida. Una segunda empresa obtiene solo sus propios resultados. |
| **5** | Datos reproducibles, navegadores de revisión y criterios de aceptación de las 15 HU. | A dirige acceso, portal y PWA. B dirige calidad y trazabilidad. Ambos corrigen en sus módulos. | Ejecutar los recorridos de punta a punta desde el repositorio actualizado y registrar resultados y pendientes. |

## Empezar el Sprint 1

En la primera sesión, definan una empresa activa por sesión cliente como punto de partida y revisen esa decisión con la matriz. Preparar dos empresas de ejemplo, una cuenta interna según los roles aprobados y al menos un usuario de prueba de cada empresa. A comparte la firma del contexto de sesión y B la lectura común de componente, pedido y orden.

En la primera tanda, A toma **HU13 1.2–1.3** y pasa el acceso de demostración a acceso con una cuenta autorizada. B toma **HU13 1.1** y **HU01 2.1–2.2**, entrega la matriz mínima y guarda el primer componente. En la siguiente tanda, A verifica permisos y enlaza las consultas de HU02, mientras B vincula el plano y prepara el alta de orden. Integrar en el orden **sesión → catálogo → orden** y cerrar con el caso integrado de HU04 4.6.

Para las tablas o archivos compartidos, asignar a una persona la modificación de esquema de cada incremento y a la otra la revisión. Si una historia depende de un campo nuevo, integrar ese cambio y su dato de prueba antes del consumidor. Así las dos ramas pueden avanzar con el mismo contrato aunque una pantalla todavía use una respuesta de prueba.

## Cuándo se puede cerrar una entrega

| Comprobación | Evidencia |
| --- | --- |
| Regla y permisos | Prueba positiva y prueba de rechazo con los datos acordados. Añadir acceso cruzado, reintento o concurrencia cuando la historia los requiera. |
| Contrato HTTP | Método, ruta, entrada y respuesta coinciden con el contrato. Si cambia, actualizar el documento y su consumidor en la misma entrega o coordinar la migración entre ambas PR. |
| Base de datos y auditoría | Migración reproducible y datos de prueba separados. Conservar quién, cuándo y qué cambió donde la historia lo exige. |
| Pantalla | Recorrido conectado a la API o al caso de uso. Revisar carga, vacío, éxito y error en móvil y escritorio según la vista. |
| Integración | `npm run lint`, `npm run typecheck`, `npm run build` y las pruebas de la historia una vez configuradas. La otra persona reproduce al menos el caso que cruza sus módulos. |

Ejemplo de primera entrega compartida. B registra un componente de muestra y adjunta un PDF válido. A lo encuentra por número de parte y verifica que una cuenta con permiso abre el PDF. Otra cuenta puede ver la ficha si la matriz se lo permite y recibe el estado de archivo no disponible. La tarea se demuestra desde la pantalla y con la respuesta esperada de la API.

[Plan de A](plan-desarrollador-a.md) · [Plan de B](plan-desarrollador-b.md) · [Plan general](plan-implementacion.md)
