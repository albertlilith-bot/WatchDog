# Roadmap interno

Este documento es una guia operativa. No sustituye a las fuentes de verdad:

- Producto y fases: `PRODUCT.md`.
- Arquitectura, stack y modelo tecnico: `ARCHITECTURE.md`.
- Skills aprobadas: `docs/SKILLS.md`.
- Estado real y siguiente tarea: `HANDOFF.md`.
- Puesta en marcha y secrets: `README.md`.

## Estado inicial

La carpeta contiene la estructura base del proyecto y Git local esta inicializado. Los SQL de healthcheck ya estan ejecutados en los tres proyectos Supabase, pero todavia no se ha ejecutado la Fase 1 en GitHub.

## Objetivo inmediato

Dejar lista la Fase 1: health check diario de proyectos Supabase configurados en DB de control, con validacion de respuesta, fallos aislados, secrets de control en GitHub Actions, semaforo persistido y dead-man's switch externo.

La app interna permite anadir proyectos nuevos sin tocar el workflow y ver el ultimo resultado de cada servicio.

## Fase 0 — Preparacion local

Estado: completada el 2026-07-28.

- Revisar documentacion base obligatoria.
- Alinear README y HANDOFF con el estado real: estructura creada, ejecucion pendiente.
- Validar que el workflow y el SQL existentes cumplen el alcance de Fase 1.
- Registrar cualquier bloqueo que dependa de servicios externos.

## Fase 1 — Supabase listo

Estado: activa.

1. Crear o conectar el repositorio remoto en GitHub.
2. Crear o elegir DB de control Supabase.
3. Ejecutar `sql/create-watchdog-control-plane.sql`.
4. Activar Auth email/password.
5. Crear usuario Auth para Albert y usuario tecnico runner.
6. Crear workspaces para las cuentas `albertlilith` y `roxiefox`.
7. Insertar runner en `watchdog_members` para cada workspace.
8. Abrir la app interna y guardar servicios activos.
9. Crear los GitHub Secrets indicados en `README.md`.
10. Crear el monitor externo en healthchecks.io y guardar `HEALTHCHECKS_PING_URL`.
11. Ejecutar el workflow manualmente desde GitHub Actions.
12. Confirmar que los checks devuelven `id = 1`.
13. Confirmar que un fallo de un proyecto no cancela los demas.
14. Confirmar que el ping de vida llega al dead-man's switch.
15. Confirmar una ejecucion programada.
16. Actualizar `HANDOFF.md` con resultados reales.

## Fase 2A — Settings interno preliminar

Estado: integrada en el workflow.

1. Crear o elegir proyecto Supabase de control.
2. Activar Auth email/password.
3. Ejecutar `sql/create-watchdog-control-plane.sql`.
4. Crear usuario Auth para Albert y usuario tecnico runner.
5. Crear workspaces por cuenta/tenant.
6. Insertar runner como miembro de los workspaces que deba comprobar.
7. Abrir la app interna.
8. Configurar URL y publishable/anon key del proyecto de control.
9. Iniciar sesion como Albert.
10. Guardar los tres servicios monitorizados en el workspace correcto.
11. Probar cada servicio desde la pagina.
12. Confirmar que el workflow lee los servicios activos desde DB de control usando el usuario runner.

## Fase 2B — App interna Next.js y semaforos

Estado: activa el 2026-07-28 por decision del usuario.

1. Sustituir la pagina HTML preliminar por una app Next.js.
2. Separar la pantalla en control plane, login, workspaces/tenants, servicios y estado.
3. Ocultar claves por defecto.
4. Mostrar un semaforo por servicio con el ultimo estado conocido.
5. Hacer que el boton `Test` ejecute un check real y guarde `green` o `red`.
6. Hacer que el runner de GitHub Actions actualice el mismo semaforo.
7. Documentar el nuevo stack, flujo y fase futura.
8. Validar build local y ausencia de secretos en el diff.

## Cierre de Fase 1

La fase solo se considera cerrada cuando:

- hay ejecucion manual correcta;
- hay ejecucion programada correcta;
- el dead-man's switch recibe ping;
- no hay secretos en el repositorio ni en logs;
- la documentacion coincide con lo ejecutado.

## Fases futuras

Bloqueadas hasta cerrar la Fase 1.

- Fase 2: configuracion declarativa y checks propios.
- Fase 3: SSL, dominios y proveedores, solo con caso real.
- Fase 4: historico, incidentes y notificaciones dedicadas, condicional.
- Fase 5: ejecucion asincrona y escala, condicional. Se abrira solo si el volumen justifica colas, workers o concurrencia limitada.
- Fase futura de administracion multi-tenant avanzada: miembros, invitaciones, roles desde UI, auditoria minima y posible admin global. Requiere aprobacion explicita y revision RLS.
