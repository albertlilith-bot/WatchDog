# Handoff

## Estado

Documentacion y proyecto alineados con la direccion actual: Infra Watchdog sigue siendo un vigia diario para Supabase, pero ya no es una pagina HTML suelta. El corte actual abre la Fase 2B: app interna Next.js con settings multi-tenant, test manual y semaforos.

La carpeta contiene una app Next.js local, el workflow de GitHub Actions, SQL de healthcheck para proyectos monitorizados y SQL de control plane multi-tenant. Los SQL de healthcheck ya estaban ejecutados en los tres proyectos Supabase iniciales. La DB de control ya fue creada por el usuario, pero debe volver a ejecutar `sql/create-watchdog-control-plane.sql` porque ahora incluye `watchdog_service_status` y politicas asociadas.

El repositorio remoto `https://github.com/albertlilith-bot/WatchDog.git` ya contiene la app y el workflow en `main`.

El usuario actual es unico, pero opera con dos cuentas de Supabase: `albertlilith` y `Roxiefox`. La app es multi-tenant: esas cuentas se modelan como workspaces, no como usuarios separados.

## Plataforma

**Codex**

## Decisiones cerradas

- Repositorio independiente: `infra-watchdog`.
- Repositorio remoto indicado por el usuario: `https://github.com/albertlilith-bot/WatchDog.git`.
- El producto es un vigia diario, no un monitor de uptime en tiempo real.
- Frecuencia base: diaria; regulable por servicio desde la configuracion, con techo ~30 min (ver `ARCHITECTURE.md`).
- Escalada explicita: si un proyecto necesita deteccion en minutos, Supabase Pro y/o monitor dedicado. No se fuerza este sistema.
- Alerta de la fase actual: email de fallo de GitHub Actions.
- Dead-man's switch (healthchecks.io) obligatorio para cerrar la Fase 1.
- La latencia es dato informativo, nunca criterio de estado.
- App interna aprobada con Next.js, React y TypeScript.
- Semaforo persistido aprobado: `green`, `red`, `unknown`.
- Multi-tenant aprobado: `watchdog_workspaces` separa cuentas/tenants; `owner`/`editor` gestionan servicios y `runner` lee servicios y escribe semaforos.
- Vista admin practica aprobada para el corte actual: tu usuario debe ser `owner` de todos los workspaces; no existe superadmin global.
- Fase futura documentada: administracion multi-tenant avanzada, historico, incidentes y notificaciones dedicadas por email/Slack/Telegram, solo con aprobacion explicita.
- GitHub Actions y `curl` para checks programados. Codex como plataforma.

## Fase activa

**Fase 1 + Fase 2B aprobada**

Incluido en el repo:

- workflow dinamico con timeout, reintentos, validacion de respuesta y paso de dead-man's switch;
- runner dinamico en `scripts/run-supabase-checks.sh`;
- escritura del ultimo semaforo desde el runner en `watchdog_service_status`;
- SQL idempotente con RLS para healthcheck;
- SQL de control plane multi-tenant en `sql/create-watchdog-control-plane.sql`;
- app interna Next.js en `src/app`;
- configuracion local con `.env.example`;
- claves ocultas por defecto en la interfaz;
- test manual por servicio desde la app, con escritura de semaforo;
- skills oficiales de Supabase instaladas en `.agents/skills/`;
- lockfile de skills en `skills-lock.json`;
- documentacion de producto, arquitectura, skills, settings y roadmap interno.

Pendiente:

1. Volver a ejecutar `sql/create-watchdog-control-plane.sql` en el SQL Editor del proyecto Supabase de control.
2. Confirmar que existen los workspaces `albertlilith` y `roxiefox`.
3. Añadir el UUID del usuario `runner` como miembro `runner` en cada workspace.
4. Añadir o revisar los tres proyectos iniciales dentro del workspace correspondiente.
5. Probar el boton `Test` en la app interna y confirmar que aparece semaforo verde/rojo.
6. Añadir GitHub Secrets de control con el usuario `runner` (nombres en `README.md`).
7. Añadir el secret `HEALTHCHECKS_PING_URL` con la Ping URL del check `infra watchdog`.
8. Ejecutar el workflow manualmente.
9. Confirmar una ejecucion programada y la recepcion del ping de vida.
10. Actualizar este documento con resultados reales.

## Roadmap interno

El plan operativo vive en `docs/ROADMAP_INTERNO.md`. Este documento conserva solo el estado real, riesgos y siguiente tarea.

## Validacion local

Realizada el 2026-07-28:

- workflow parseado y estructura esperada confirmada;
- scripts bash embebidos validados con `bash -n`;
- runner dinamico validado de forma estatica;
- nombres de secrets de control cruzados entre workflow y README;
- SQL revisado de forma estatica: tabla tecnica, fila `id = 1`, RLS activo, `grant select` a `anon` y politica `using (id = 1)`;
- SQL de control plane revisado de forma estatica: RLS activo, grants solo a `authenticated`, workspaces multi-tenant, usuario `runner`, rechazo de `sb_secret_` y estado `watchdog_service_status`;
- SQL de settings corregido tras error real `infinite recursion detected in policy for relation "watchdog_members"`: las politicas usan helpers internos en `watchdog_private` para evitar recursividad RLS;
- app Next.js validada con `npm run typecheck`;
- app Next.js validada con `npm run build`;
- app servida con `npm start` y respuesta HTTP 200 en `http://127.0.0.1:3000`;
- repositorio remoto creado y actualizado en `main`;
- workflow `.github/workflows/supabase-watchdog.yml` confirmado en GitHub;
- GitHub Secrets configurados por el usuario;
- SQL de control plane re-ejecutado por el usuario;
- usuario `runner` añadido como miembro `runner` en los workspaces 1 y 2;
- ejecucion manual del workflow `30401812440`: encontro 3 servicios activos, `llm-router` OK, `roxiefox84-blip` OK, `lorente-san-fiscal` fallo por DNS (`Could not resolve host: svrdrxksdvvtclkzwtvx.supabase.co`);
- dead-man's switch confirmado en ejecuciones manuales: job `Dead-man's switch` finalizo en success;
- auditoria npm sin vulnerabilidades conocidas;
- busqueda local sin secretos reales detectados;
- `git diff` y `git status` revisados.

## Riesgos abiertos

- `lorente-san-fiscal` no resuelve DNS desde GitHub Actions. Hay que revisar si la URL del proyecto Supabase es correcta, si el proyecto existe/sigue activo o si conviene desactivar temporalmente ese servicio.
- `next dev` arranca, pero en este Mac aparece `EMFILE: too many open files, watch`; `npm start` funciona correctamente tras `npm run build`.
- El cron de GitHub puede ejecutarse con retraso (irrelevante en frecuencia diaria).
- GitHub desactiva workflows programados tras 60 dias sin actividad del repo; lo cubre el dead-man's switch una vez activo.

## Criterio de cierre de la Fase 1

- Tres checks correctos con validacion de respuesta.
- Ejecucion manual correcta.
- Ejecucion programada correcta.
- Semaforos actualizados por el workflow.
- Ping de vida recibido en healthchecks.io.
- Fallos aislados.
- Sin secretos expuestos.
- Documentacion alineada con la implementacion.
