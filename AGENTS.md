# Implementar entregas de SYCLOX

SYCLOX es la PWA industrial de HANEX. Usa Next.js App Router y TypeScript. Las pantallas responsivas ya existen en `src/app` y `src/modules`.

1. Abre la ficha asignada en el [plan de A](arquitectura/plan-desarrollador-a.md) o el [plan de B](arquitectura/plan-desarrollador-b.md). El [plan maestro](arquitectura/plan-implementacion.md) indica qué entrega habilita a las siguientes y qué decisiones esperan confirmación.
2. Busca el ID de la ficha en el [contrato de API](arquitectura/api-v1.md). Usa los campos, permisos y estados definidos allí y los casos sintéticos del [modelo](arquitectura/modelo-y-contratos.md).
3. Implementa los casos de uso en el módulo dueño y reutilízalos desde sus pantallas y handlers. Conecta las vistas existentes. Resuelve permiso y alcance en servidor e incorpora la persistencia que corresponda a la ficha.
4. Ejecuta `npm run lint`, `npm run typecheck` y `npm run build`. Comprueba los casos de aceptación de la ficha. Entrega el resultado, comandos y la dependencia concreta si queda una integración pendiente.

Las decisiones pendientes se registran en el [plan maestro](arquitectura/plan-implementacion.md#decisiones-que-afectan-al-código). Usa los datos sintéticos y dependencias inyectadas al probar una ficha antes de que el módulo productor esté disponible.
