# B1-01 · Identidad, contrato para A1-01 y piloto relacional

## Contrato para A

Las firmas canónicas son `SesionPublica`, `SessionResolution`, `SessionResolver` y `Actor` en [actor.ts](../src/server/auth/actor.ts). Las vistas pueden importar `SesionPublica` con `import type`. Los casos de uso y layouts resuelven el actor en servidor mediante `resolveCurrentSession(): Promise<SessionResolution>`, `requirePageActor(ambito): Promise<Actor>` o `requireActorWithAmbito(ambito): Promise<Actor>`, según el contexto.

| Interfaz | Comportamiento |
| --- | --- |
| `POST /api/auth/sign-in/email` | Recibe `{ email, password }`. Devuelve `{ user, session }` y establece la cookie. Las credenciales incorrectas y las cuentas inactivas devuelven `401 CREDENCIALES_INVALIDAS`. |
| `GET /api/v1/sesion` | Devuelve `{ data: SesionPublica }` o `401 SESION_REQUERIDA`. |
| `POST /api/auth/sign-out` | Revoca la sesión persistida, retira la cookie y devuelve `{ ok: true }`. |
| `POST /api/auth/forget-password` | Mantiene `{ accepted: true }` y el registro local existente. |

`SesionPublica` expone `usuario: { id, nombre }`, `ambito: 'interno' | 'cliente'`, `empresa: { id, nombre } | null` y `permisos: PermisoCodigo[]`. A usa los permisos efectivos para la navegación. Los servicios vuelven a verificar la capacidad y el alcance del recurso. El resultado interno discrimina éxito de `ausente`, `vencida`, `revocada` y `deshabilitada`. Los rechazos HTTP siguen el contrato de problemas del repositorio.

Los perfiles adicionales se combinan dentro del ámbito de la cuenta y comparten su restricción de empresa. Las denegaciones explícitas tienen precedencia. Se conserva el perfil original para registros existentes. Las concesiones por empresa con conjuntos de roles distintos para una misma cuenta quedan sujetas a la matriz que apruebe HANEX.

### Entrada y navegación de A1-01

El formulario de acceso y las rutas `/` y `/acceso` envían a la cuenta interna a `/modulos` y a la cuenta cliente a `/portal`. `/inicio` conserva el dashboard y requiere `produccion.resumen.leer`. Una página protegida redirige a `/acceso` si falta sesión y devuelve `403` si la sesión interna carece de la capacidad requerida.

El archivo compartido [workspace-access.ts](../src/modules/identidad/workspace-access.ts) define los destinos y las capacidades existentes de entrada a cada página. A lo usa en la cuadrícula de módulos y la navegación interna de [shell.tsx](../src/ui/shell.tsx). B lo usa con el actor del servidor en [guards.ts](../src/server/auth/guards.ts), antes de que la página cargue sus datos. Los servicios y endpoints mantienen sus controles de operación y alcance. [next.config.ts](../next.config.ts) habilita la respuesta HTTP 403 de páginas con `authInterrupts` de Next.js. Administración queda oculta y denegada hasta que exista la concesión independiente definida en la matriz.

## Configuración y evidencia HTTP

Configurar `SYCLOX_SESSION_SECRET` con al menos 32 bytes aleatorios codificados, por ejemplo con `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Guardar el valor fuera del repo y mantenerlo estable entre reinicios y réplicas. Cambiarlo fuerza un nuevo inicio de sesión. En producción, la cookie es `Secure` y el cliente debe entrar por HTTPS. Detrás de un proxy, configurar `SYCLOX_PUBLIC_ORIGIN` con el origen HTTPS exacto y sin barra final. Mantener las cuentas sintéticas en entornos aislados.

`npm run build` seguido de `npm run test:hu16` ejecuta la suite contra un proceso Next.js real con una base JSON temporal dedicada. Incluye reinicio de la aplicación con el mismo secreto y verificación de revocación. Los casos de vencimiento, deshabilitación posterior y multirrol preparan solo el archivo sintético temporal. La prueba HTTP comprueba el atributo `Secure`; la terminación TLS debe comprobarse en el entorno de despliegue.

## Decisión de persistencia

Mantener JSON para esta entrega. La cola actual serializa escrituras dentro de un proceso y el reemplazo de archivo permite persistir tras reiniciar. Cada transacción lee y reescribe el conjunto completo. La cola carece de coordinación entre procesos y el archivo carece de restricciones relacionales, aislamiento concurrente y control de migraciones.

Proponer PostgreSQL 18 con su revisión menor vigente para el piloto. El esquema adjunto usa claves foráneas, unicidad de correo y huella de sesión, integridad de ámbito y transacciones. Versionar migraciones SQL y empezar por un puerto de persistencia de identidad con operaciones de cuenta, sesión y revocación. El adaptador JSON y el candidato relacional deberán pasar la misma suite de contrato antes de cambiar la implementación. Conservar el ámbito activo dentro de cada sesión y verificar membresía, empresa, cuenta y vigencia en cada resolución. Evitar escritura doble provisional y separar los archivos privados del adaptador relacional. [Versiones PostgreSQL](https://www.postgresql.org/support/versioning/) · [Transacciones](https://www.postgresql.org/docs/current/tutorial-transactions.html)

El repo declara Node `^22.13.0 || ^24.0.0`; se inspeccionó con Node 24.13.0, Next 16.4.6 y TypeScript 5.9.3. Los mínimos de Prisma ORM 7 son compatibles con estos motores. Prisma aporta acceso tipado y un flujo de migraciones, con costo de generación, adaptador y actualización de dependencias. Probar primero las restricciones en SQL y evaluar el cliente tipado al introducir el adaptador, con versión exacta en el lockfile. Better Auth puede aportar flujos de identidad de proveedor si HANEX los requiere. El servicio actual cubre la sesión de HU16 y conserva el RBAC de SYCLOX. [Requisitos oficiales de Prisma ORM 7](https://www.prisma.io/docs/orm/v7/reference/system-requirements)

## Reproducción del piloto PostgreSQL

La máquina de esta entrega carece de un motor local disponible para el piloto. La migración y la semilla siguientes quedan preparadas para una instancia local desechable. La prueba relacional todavía requiere ejecución real, incluida la paridad del adaptador en Node.

Desde la raíz del repo y con las herramientas de PostgreSQL en `PATH`, crear un clúster nuevo dedicado. Usar un puerto libre y acceso local. `initdb -W` pide la contraseña de este clúster.

```powershell
$pgPilot = Join-Path ([IO.Path]::GetTempPath()) ("syclox-pg-" + [guid]::NewGuid())
initdb -D $pgPilot -U syclox_pilot -A scram-sha-256 -W
pg_ctl -D $pgPilot -l (Join-Path $pgPilot 'postgres.log') -o "-h 127.0.0.1 -p 55432" -w start
createdb -h 127.0.0.1 -p 55432 -U syclox_pilot syclox_b1_pilot
psql -X -h 127.0.0.1 -p 55432 -U syclox_pilot -d syclox_b1_pilot -v ON_ERROR_STOP=1 -f arquitectura/b1-01-identidad.sql -f arquitectura/b1-01-identidad-seed.sql
```

1. Abrir dos terminales con `psql -X -h 127.0.0.1 -p 55432 -U syclox_pilot -d syclox_b1_pilot`. En ambas ejecutar `SELECT pg_backend_pid(), current_database();` y comprobar PID distintos y el mismo nombre de base.
2. En A, ejecutar `BEGIN; UPDATE b1_identidad.sesion SET revocada_en = now() WHERE id = 'demo-revocable';`. En B, ejecutar `SELECT revocada_en IS NULL FROM b1_identidad.sesion WHERE id = 'demo-revocable';`. Debe devolver verdadero. Ejecutar `ROLLBACK;` en A y verificar que el valor en B sigue siendo verdadero.
3. Repetir el `UPDATE` en A con autocommit. La misma consulta en B debe devolver falso. Cerrar ambas consolas, ejecutar `pg_ctl -D $pgPilot -w restart` y volver a conectar.
4. Consultar `SELECT id FROM b1_identidad.sesion WHERE revocada_en IS NULL AND expira_en > now() ORDER BY id;`. La única sesión devuelta debe ser `demo-vigente`. Consultar luego `demo-revocable` y verificar que conserva la fecha de revocación. Detener el piloto con `pg_ctl -D $pgPilot -w stop`.

El SQL del piloto cubre integridad y durabilidad básicas. El adaptador de aplicación deberá incorporar credenciales, permisos efectivos, reglas de alcance interno y la consulta completa de resolución de actor antes de operar con cuentas reales.
