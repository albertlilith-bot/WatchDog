# Arquitectura

## 1. Estilo

Arquitectura por capas, mínima:

```text
Scheduler (GitHub Actions)
    │
    ▼
Config loader (Supabase control DB)
    │
    ▼
Check runner (bash + curl + jq)
    │
    ▼
Resultado normalizado
    │
    ├── Logs del workflow
    ├── Último estado en Supabase control DB
    ├── Alerta: email de fallo de GitHub Actions
    └── Dead-man's switch: ping externo de vida

App interna (Next.js)
    │
    ├── Settings multi-tenant
    ├── Test manual
    └── Semáforos por servicio
```

La Fase 1 implementa scheduler, checks Supabase, DB de control de servicios y dead-man's switch. La Fase 2B, abierta el 2026-07-28, añade una app interna Next.js y persistencia mínima del último estado.

## 2. Componentes

### Scheduler

GitHub Actions con cron diario y `workflow_dispatch`.

Límites conocidos, aceptados y documentados:

- El cron de GitHub se retrasa habitualmente 15–60 minutos. Irrelevante en frecuencia diaria.
- Repo privado: 2.000 minutos gratuitos/mes. El techo práctico de frecuencia es ~30 minutos; por debajo, el coste y la imprecisión del cron lo descartan.
- GitHub desactiva los workflows programados tras 60 días sin actividad en el repo. Este riesgo lo cubre el dead-man's switch.

**Trigger de escalada:** si un servicio necesita detección por debajo de ~30 minutos, no se fuerza GitHub Actions. La respuesta es Supabase Pro (elimina las pausas) y/o un monitor dedicado. Decisión explícita, registrada en `PRODUCT.md`.

### Dead-man's switch

Al final de cada ejecución, el workflow hace ping a un servicio externo (healthchecks.io, plan gratuito) con `if: always()`. Si el ping no llega en el plazo esperado, el servicio externo avisa por email.

- Secret: `HEALTHCHECKS_PING_URL`.
- El paso se omite sin error si el secret no está configurado, pero el cierre de la Fase 1 exige que esté activo.
- El ping confirma que el workflow se ejecutó, no que los checks pasaran: los fallos de checks ya generan email de GitHub.

### Config loader

El workflow inicia sesión contra la DB de control con un usuario técnico de Supabase Auth y lee `public.watchdog_services`.

Secrets del control plane:

- `WATCHDOG_CONTROL_SUPABASE_URL`
- `WATCHDOG_CONTROL_SUPABASE_KEY`
- `WATCHDOG_CONTROL_EMAIL`
- `WATCHDOG_CONTROL_PASSWORD`

El runner no usa `service_role`. La key del control plane debe ser anon/publishable y el acceso real lo decide RLS mediante el usuario autenticado.

La DB de control usa `public.watchdog_workspaces` y `public.watchdog_members` para separar tenants. Un usuario puede pertenecer a varios workspaces; cada workspace representa una cuenta, cliente o agrupación operativa.

- `owner`: puede leer y editar servicios;
- `editor`: puede leer y editar servicios;
- `runner`: puede leer servicios para GitHub Actions.

### Check runner

Cada check recibe:

- identificador del servicio;
- proveedor;
- tipo de check;
- endpoint o referencia no sensible;
- anon/publishable key guardada en la DB de control;
- timeout y reintentos;
- regla de éxito (respuesta esperada, no solo código HTTP).

El runner actual ejecuta los servicios de forma secuencial. Esto es deliberado para el volumen inicial: es más fácil de auditar, reduce ruido y evita introducir colas antes de necesitarlas.

Si el volumen crece, no se debe lanzar una ráfaga sin control. La evolución correcta es una ejecución asíncrona con concurrencia limitada.

### Resultado normalizado

```text
service_id
provider
check_type
status        # green | red | unknown
checked_at
http_status
message
latency_ms    # informativo, nunca criterio de estado
```

Sin `incident_key` ni transiciones de estado: con granularidad diaria, la alerta es el fallo de la ejecución, no la transición. El último resultado se guarda en `public.watchdog_service_status` para alimentar la vista interna.

### Settings

La configuración vive en una DB de control mediante `public.watchdog_workspaces`, `public.watchdog_members`, `public.watchdog_services` y una app interna Next.js.

Cada servicio pertenece a un workspace. La tabla de servicios guarda:

- identificador y nombre del servicio;
- proveedor y tipo de check;
- URL del proyecto Supabase monitorizado;
- anon/publishable key del proyecto monitorizado;
- path y regla esperada;
- estado activo/pausado.

No guarda `service_role`, tokens privados, credenciales de base de datos ni `HEALTHCHECKS_PING_URL`.

El workflow lee automáticamente todos los servicios activos (`enabled = true`). Añadir un proyecto en settings lo incluye en la siguiente ejecución.

La interfaz de settings separa cuatro conceptos:

- conexion al control plane, guardada localmente en el navegador;
- sesion Auth del usuario humano;
- workspaces como tenants;
- servicios/proyectos monitorizados dentro de cada workspace.

La vista `Todos los workspaces` no es un rol global: muestra la union de servicios que RLS ya permite leer al usuario actual.

### Semáforos

`public.watchdog_service_status` guarda solo el último estado conocido de cada servicio.

- `green`: el último check pasó.
- `red`: el último check falló.
- `unknown`: todavía no hay resultado.

La tabla puede ser escrita por `owner`, `editor` y `runner` del workspace del servicio. Esto permite dos flujos:

- GitHub Actions escribe el resultado programado usando el usuario técnico `runner`.
- La app interna escribe el resultado de una prueba manual usando el usuario humano autenticado.

No es un histórico. El histórico y la gestión formal de incidentes quedan para una fase futura.

### Ejecución asíncrona futura

Esta sección documenta la dirección para un escenario de cientos o miles de checks. No pertenece al corte actual.

Modelo previsto:

```text
watchdog_runs
    │
    ├── started_at
    ├── finished_at
    ├── status        # running | success | failed | partial | expired
    └── summary

watchdog_check_jobs
    │
    ├── run_id
    ├── service_id
    ├── status        # queued | running | green | red | expired
    ├── attempt_count
    ├── started_at
    ├── finished_at
    └── message
```

Reglas:

- cada servicio genera un trabajo independiente dentro de una ejecución;
- la app debe poder mostrar resultados parciales mientras otros checks siguen pendientes;
- los timeouts y reintentos se aplican por servicio;
- un check lento, bloqueado o caído no bloquea la escritura del resto;
- la concurrencia debe ser acotada, por ejemplo lotes de 10-25 checks, no 1000 peticiones simultáneas;
- el semáforo de `watchdog_service_status` sigue siendo el último estado visible, derivado del último job terminado de cada servicio;
- una ejecución global puede terminar como `partial` si algunos servicios fallan y otros pasan.

Opciones técnicas futuras:

- GitHub Actions con matriz y `strategy.fail-fast: false` para una escala moderada;
- runner propio con workers y cola cuando el volumen o la frecuencia superen GitHub Actions;
- Supabase Queues, Vercel Queues u otra cola gestionada solo si hay un caso real.

## 3. Stack aprobado

Única fuente de verdad del stack. `README.md` y `PRODUCT.md` no lo duplican.

| Capa | Tecnología |
|---|---|
| Repositorio y CI | GitHub + GitHub Actions |
| Checks | Bash + `curl` + `jq` |
| Secretos | GitHub Secrets |
| App interna | Next.js + React + TypeScript + CSS |
| Configuración y último estado | Supabase |
| Dead-man's switch | healthchecks.io (gratuito) |
| Despliegue app interna | Vercel, cuando se conecte el repo |
| Desarrollo | Codex |

No se incorporan Tailwind, shadcn/ui ni librerías de gráficos en este corte. Si la app crece hacia dashboard avanzado, se reevaluará con una decisión explícita.

## 4. Fase 1: Supabase

### Endpoint

```text
/rest/v1/healthcheck?select=id&id=eq.1&limit=1
```

La regla de éxito valida el cuerpo de la respuesta (`id = 1`), no solo el código HTTP.

### Tabla técnica

```sql
public.healthcheck (
  id integer primary key,
  created_at timestamptz not null
)
```

Contiene una fila con `id = 1`. Esta consulta cuenta como actividad para Supabase, por lo que el mismo check cumple el keep-alive.

La puesta en marcha está en `README.md`.

### DB de control

`sql/create-watchdog-control-plane.sql` crea `public.watchdog_workspaces`, `public.watchdog_members`, `public.watchdog_services` y `public.watchdog_service_status` en un proyecto Supabase de control. Tiene RLS activo. El mismo usuario puede gestionar varios workspaces, por ejemplo uno para `albertlilith` y otro para `roxiefox`. El workflow inicia sesión como un usuario con rol `runner`, lee servicios activos de los workspaces donde sea miembro y escribe el último semáforo de cada servicio.

### Aislamiento

El runner recorre todos los servicios activos y acumula fallos. Un fallo no corta los checks restantes; el job falla al final si uno o más servicios fallaron.

## 5. Seguridad

- Claves `anon` o `publishable` para checks de solo lectura.
- RLS activo y permiso `select` limitado a la tabla técnica.
- Sin claves `service_role`.
- Sin credenciales en Git ni logs.
- Sin consultas a tablas de negocio.
- El workflow solo escribe `watchdog_service_status`; no modifica configuración ni tablas de negocio.
- La URL del dead-man's switch se trata como secret aunque no sea sensible.
- Las settings persistidas no deben contener claves privilegiadas ni secretos de infraestructura.

Las integraciones futuras aplicarán mínimo privilegio y separarán credenciales de lectura y administración.

## 6. Decisiones aplazadas

No se decide todavía:

- mecanismo de periodicidad por servicio dentro del techo del scheduler;
- si se mantiene un fallback `services.yml`;
- administracion global de usuarios, invitaciones y roles desde la interfaz;
- historico de resultados, incidentes y notificaciones dedicadas.
- modelo de colas, workers y concurrencia para ejecuciones masivas.

## 7. Drift

Existe drift si:

- se implementa una fase futura sin aprobación;
- el stack cambia sin actualizar este documento;
- aparecen secretos versionados;
- el monitor consulta datos de negocio;
- una comprobación puede bloquear las demás;
- la latencia se usa como criterio de estado;
- aparece canal de alertas dedicado sin haber abierto su fase;
- la app interna empieza a actuar como histórico;
- se lanzan checks masivos sin limite explicito de concurrencia;
- el mismo dato de configuración vive en más de un documento.
