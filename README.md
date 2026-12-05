# SYCLOX

Plataforma modular de gestión empresarial e industrial en desarrollo para HANEX S.A.C. El MVP prioriza el seguimiento interno de fabricación desde una referencia comercial aceptada hasta la recepción de piezas liberadas.

## Desarrollo local

Node.js 24 recomendado. Los motores admitidos se declaran en `package.json`.

```powershell
npm ci
npm run dev
```

Abre [SYCLOX en local](http://localhost:3000/acceso). En desarrollo, la pantalla separa las cuentas DEMO nominativas de las cuentas técnicas y permite seleccionar su correo. La sesión dirige al centro de módulos o al portal cliente. Los flujos operativos conectados usan la persistencia JSON.

### Migración de cuentas DEMO

Detén el servidor. Los comandos asumen el directorio de datos predeterminado. Si usas `SYCLOX_DATA_DIR`, pasa el archivo `syclox-db.json` de ese directorio.

```powershell
node scripts/migrate-demo-rbac.mjs .data/syclox-db.json
```

Revisa las altas previstas. Introduce una contraseña exclusiva de DEMO de al menos 12 caracteres y aplica la migración. El comando crea un respaldo `.rbac-<fecha>.bak` junto al JSON antes de reemplazarlo.

```powershell
$demoSecure = Read-Host 'Contraseña exclusiva de DEMO' -AsSecureString
$env:SYCLOX_DEMO_PASSWORD = [System.Net.NetworkCredential]::new('', $demoSecure).Password
try {
  node scripts/migrate-demo-rbac.mjs .data/syclox-db.json --apply
} finally {
  Remove-Item Env:SYCLOX_DEMO_PASSWORD
}
node scripts/migrate-demo-rbac.mjs .data/syclox-db.json
npm.cmd run dev
```

La última vista previa debe indicar cero altas y cero actualizaciones. Si ya están dadas de alta y solo se actualizan roles, `--apply` conserva sus contraseñas y puede ejecutarse sin definir `SYCLOX_DEMO_PASSWORD`. Para una base DEMO nueva, puedes iniciar desarrollo con `SYCLOX_DEMO_PASSWORD` ya configurada y la semilla añadirá las seis cuentas desde el inicio. La pantalla de acceso de producción omite los selectores y el inicio rápido DEMO.

| Recorrido | Ruta |
| --- | --- |
| Centro de módulos | `/modulos` |
| Dashboard de producción | `/inicio` |
| Recorrido sintético de solo lectura | `/produccion/recorrido` |
| Órdenes y programación de muestra | `/produccion` → `/produccion/OP-1054/programacion` |
| Catálogo y ficha técnica | `/catalogo` → `/catalogo/NP-2048` |
| Cotizador de Stitch | `/comercial/cotizaciones/COT-2026-0440` |
| Calidad, materiales y posventa | `/calidad` · `/materiales` · `/posventa` |
| Portal cliente de muestra | `/portal` |

El recorrido sintético muestra una orden de 50 piezas, dos operaciones y una pausa excluida del tiempo efectivo. El caso produce 50 piezas, libera 40, recibe 20 y bloquea un lote de 10. El selector también permite consultar órdenes persistidas según los permisos de la sesión.

## Implementación por entregas

- [Plan maestro y decisiones pendientes](arquitectura/plan-implementacion.md)
- [Fichas de A](arquitectura/plan-desarrollador-a.md) y [fichas de B](arquitectura/plan-desarrollador-b.md)
- [Product Backlog](arquitectura/product-backlog.md) y [matriz provisional](arquitectura/roles-y-permisos.md)
- [Modelo de dominio](arquitectura/modelo-y-contratos.md) y [contrato HTTP](arquitectura/api-v1.md)
- [Mapa de vistas](arquitectura/mapa-vistas.md) y [procesos e integraciones](arquitectura/procesos-e-integraciones.md)
- [Handoff para el desarrollador A](arquitectura/handoff-desarrollador-a.md)

`src/app` contiene rutas y layouts. `src/modules` agrupa las vistas y el código de negocio por dominio. `src/ui` contiene navegación y componentes comunes. `public/media` conserva ilustraciones de Stitch.

Verifica con `npm run lint`, `npm run typecheck`, `npm run build` y `git diff --check`. El script de tipos genera los contratos de rutas antes de ejecutar TypeScript.
