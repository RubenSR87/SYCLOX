# SYCLOX

Base de la plataforma de gestión industrial de HANEX. Contiene el diseño de Stitch adaptado a Next.js y vistas navegables de todos los módulos previstos. La demostración usa datos de ejemplo y simula las operaciones de escritura.

## Desarrollo local

Se recomienda Node.js 24 con npm. Instala las dependencias desde la raíz del repositorio y abre la aplicación.

```powershell
npm ci
npm run dev
```

Abre [SYCLOX en local](http://localhost:3000) y selecciona **Vista interna** o **Portal cliente**. La pantalla de acceso permite revisar sus estados visuales. Las vistas de demostración se abren sin cuenta.

| Recorrido de ejemplo | Ruta |
| --- | --- |
| Dashboard de producción | `/inicio` |
| Catálogo y ficha técnica de Stitch | `/catalogo` → `/catalogo/NP-2048` |
| Cotizador de Stitch | `/comercial/cotizaciones/COT-2026-0440` |
| Órdenes, programación y trabajo de planta | `/produccion` → `/produccion/OP-1054` → `/produccion/OP-1054/programacion` |
| Calidad, materiales y posventa | `/calidad` · `/materiales` · `/posventa` |
| Solicitudes, cotizaciones publicadas, pedidos y reportes | `/portal` |

## Implementación por entregas

```text
src/app/          Rutas y layouts de acceso, operación interna y portal cliente
src/modules/      Vistas y datos de ejemplo organizados por módulo de negocio
src/ui/           Navegación, componentes visuales y formularios compartidos
public/media/     Imágenes ilustrativas de Stitch disponibles en local
arquitectura/     Planes maestros, contrato HTTP, reglas y mapa de vistas
```

Para implementar un módulo, asigna al agente el ID de una ficha y el plan de su desarrollador. La ficha indica archivos, dependencias, rutas y pruebas. El repositorio contiene el contexto de negocio y las pantallas que necesita.

- [Plan maestro de implementación y primera asignación](arquitectura/plan-implementacion.md)
- [Plan maestro del Desarrollador A](arquitectura/plan-desarrollador-a.md) y [plan maestro del Desarrollador B](arquitectura/plan-desarrollador-b.md)
- [Contrato de API por entrega](arquitectura/api-v1.md)
- [Modelo de dominio, reglas y datos de prueba](arquitectura/modelo-y-contratos.md)
- [Mapa de vistas y rutas](arquitectura/mapa-vistas.md)

Verifica los cambios de cada rama con `npm run lint`, `npm run typecheck` y `npm run build`. El script de tipos genera los contratos de rutas antes de ejecutar TypeScript.
