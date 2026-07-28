# Infra Watchdog

Vigía diario ligero para proyectos personales y pequeños SaaS. Mantiene vivos los proyectos Supabase del plan gratuito (keep-alive) y detecta roturas silenciosas: servicios que responden mal, crons parados, certificados a punto de caducar.

No es un monitor de uptime en tiempo real. La alerta es el email de fallo de GitHub Actions y un dead-man's switch externo vigila que el propio watchdog siga ejecutándose.

## Plataforma de desarrollo

**Codex**

Codex debe empezar por `AGENTS.md`.

## Estado actual

Fase 1 en preparación: health checks diarios de proyectos Supabase definidos en una DB de control, ejecutados con GitHub Actions, más dead-man's switch. Los SQL de healthcheck ya están ejecutados en los tres proyectos Supabase iniciales; la DB de control ya fue creada y falta cerrar la conexión con GitHub Actions y verificar ejecuciones.

La app interna permite gestionar workspaces, ver todos los servicios accesibles, añadir proyectos y probarlos manualmente. El último resultado queda guardado como semáforo en la DB de control.

El detalle de producto y fases está en `PRODUCT.md`; el stack y la arquitectura, en `ARCHITECTURE.md`.

## Estructura

```text
infra-watchdog/
├── .agents/skills/
├── .github/workflows/supabase-watchdog.yml
├── docs/SKILLS.md
├── docs/ROADMAP_INTERNO.md
├── docs/SETTINGS.md
├── src/app/
├── src/components/
├── src/lib/
├── sql/create-healthcheck.sql
├── sql/create-watchdog-control-plane.sql
├── AGENTS.md
├── PRODUCT.md
├── ARCHITECTURE.md
├── HANDOFF.md
├── README.md
├── package.json
├── skills-lock.json
└── .gitignore
```

## Puesta en marcha (Fase 1)

1. Crear o elegir un proyecto Supabase de control.
2. Activar Auth con email/password.
3. Ejecutar `sql/create-watchdog-control-plane.sql`.
4. Instalar dependencias y arrancar la app interna:

```bash
npm install
npm run dev
```

5. Abrir `http://127.0.0.1:3000`.
6. Crear un usuario Auth para ti y un usuario técnico `runner` en la DB de control.
7. Crear workspaces desde settings, por ejemplo `albertlilith` y `roxiefox`.
8. Añadir el usuario `runner` como miembro `runner` de cada workspace.
9. Añadir los proyectos a monitorizar dentro del workspace correspondiente.
10. Crear los GitHub Secrets:

```text
WATCHDOG_CONTROL_SUPABASE_URL
WATCHDOG_CONTROL_SUPABASE_KEY
WATCHDOG_CONTROL_EMAIL
WATCHDOG_CONTROL_PASSWORD
HEALTHCHECKS_PING_URL   # dead-man's switch (healthchecks.io)
```

11. No usar claves `service_role`; solo `anon`/`publishable`.
12. Ejecutar el workflow manualmente (`workflow_dispatch`) y verificar la ejecución programada.

## App interna

La app puede recibir la conexión del control plane de dos formas:

- desde la pantalla inicial, guardado en `localStorage` del navegador;
- mediante `.env.local`, usando las variables de `.env.example`:

```text
NEXT_PUBLIC_WATCHDOG_CONTROL_SUPABASE_URL
NEXT_PUBLIC_WATCHDOG_CONTROL_SUPABASE_KEY
```

La key visible en el navegador debe ser `anon`/`publishable`, nunca `service_role`.

## Settings preliminar

La DB de control puede ser un proyecto Supabase dedicado o uno de los proyectos existentes. Si se reutiliza un proyecto existente, Infra Watchdog solo añade tablas técnicas y no consulta tablas de negocio.

El detalle está en `docs/SETTINGS.md`.

## Documentos

- `PRODUCT.md`: definición del producto, checks, alertas y fases.
- `ARCHITECTURE.md`: arquitectura, stack aprobado y límites técnicos.
- `docs/SKILLS.md`: skills aprobadas por fase.
- `docs/ROADMAP_INTERNO.md`: plan operativo interno.
- `docs/SETTINGS.md`: DB de control y página interna de settings.
- `.agents/skills/`: skills instaladas para la fase activa.
- `skills-lock.json`: hashes de las skills instaladas.
- `HANDOFF.md`: estado real y siguiente tarea.
- `AGENTS.md`: reglas de trabajo para Codex.
