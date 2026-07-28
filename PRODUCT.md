# Infra Watchdog — Documento maestro de producto

## 1. Definición

Infra Watchdog es un vigía diario ligero para proyectos personales y pequeños SaaS. Cumple dos funciones:

1. **Keep-alive**: impedir que Supabase pause proyectos del plan gratuito por inactividad.
2. **Detección de roturas silenciosas**: avisar cuando algo dejó de funcionar y nadie lo está mirando.

No es un monitor de uptime en tiempo real. Responde a estas preguntas:

1. ¿Siguen vivos los proyectos?
2. ¿Responden lo que se espera de ellos?
3. ¿Algo lleva roto desde la última comprobación?
4. ¿Algo va a caducar (SSL, dominio)?

## 2. Problema

El origen del proyecto: Supabase pausa los proyectos gratuitos tras un periodo de inactividad. Bastan consultas regulares para mantenerlos activos.

El problema ampliado: en proyectos sin equipo dedicado, el fallo típico no es la caída puntual sino la rotura silenciosa — una API que devuelve 500 desde un deploy, un cron que dejó de ejecutarse, un certificado caducado, una key rotada. Cada proveedor muestra su estado por separado y nadie mira a diario.

Infra Watchdog centraliza estas comprobaciones con coste operativo cero.

## 3. Usuario objetivo

- Propietarios de varios proyectos digitales.
- Desarrolladores independientes.
- Pequeños equipos y creadores de SaaS.

No pretende sustituir herramientas de observabilidad como Datadog o Grafana, ni un monitor de uptime por minutos.

## 4. Propuesta de valor

- Keep-alive automático de proyectos Supabase.
- Detección diaria de roturas con validación de respuesta esperada.
- Aviso por email sin infraestructura propia (notificación de fallo de GitHub Actions).
- Vigilancia del propio vigía (dead-man's switch).
- Coste cero y mantenimiento mínimo.
- Crecimiento solo ante casos reales.

## 5. Checks

### Tipos previstos

- Disponibilidad HTTP con validación de la respuesta esperada.
- Consulta de base de datos (cumple keep-alive y salud a la vez).
- Heartbeat de cron o automatización.
- Caducidad de dominio o certificado SSL.
- Estado de deployment o función, cuando el proveedor lo permita.

La latencia se registra como dato informativo, no como criterio de estado: con una muestra diaria es ruido, no señal.

### Periodicidad

- Regulable por servicio; por defecto, diaria.
- El techo del scheduler actual es ~30 minutos (ver `ARCHITECTURE.md`).
- Si un proyecto necesita detección en minutos, la respuesta no es forzar este sistema: es Supabase Pro y/o un monitor dedicado. Esta escalada es una decisión explícita, no una fase.

### Proveedores

Solo se incorpora un proveedor cuando existe un caso real. Ahora: Supabase. Después: APIs propias, dominios/SSL, Render, Vercel.

## 6. Alertas y vista de estado

- La alerta de la fase actual es el email automático de GitHub al fallar el workflow. Es suficiente mientras el volumen de servicios sea bajo.
- El dead-man's switch externo vigila que el vigía siga ejecutándose. Un monitor que muere en silencio es peor que no tener monitor.
- Un canal dedicado (Telegram/Slack) solo se valorará si el email demuestra ser insuficiente.
- La vista interna aprobada muestra el último estado de cada servicio con semáforo: verde si el último check pasó, rojo si falló y desconocido si aún no se ha comprobado.
- La vista interna no sustituye al workflow: GitHub Actions sigue siendo quien ejecuta las comprobaciones programadas.

## 7. Principios

1. Menos es más.
2. El fallo debe ser evidente; el estado normal, silencioso.
3. Un proveedor no debe condicionar el resto.
4. Los secretos nunca se guardan en Git.
5. Las comprobaciones son de solo lectura por defecto.
6. El monitor no utiliza tablas de negocio.
7. La arquitectura crece solo ante necesidades reales.
8. Cada fase debe cerrar antes de iniciar la siguiente.
9. El sistema no debe costar más que el problema: si un proyecto exige más garantías, se paga el plan del proveedor o un monitor dedicado.
10. La escala no se resuelve lanzando todo a la vez: si el volumen crece, se usa concurrencia limitada y resultados parciales.

## 8. Fases

### Fase 1 — MVP Supabase

Validar el núcleo con tres proyectos Supabase.

Incluye:

- ejecución diaria y manual;
- health check de base de datos con validación de respuesta;
- reintentos, timeout y aislamiento de fallos;
- configuración de servicios desde DB de control;
- credenciales de acceso a la DB de control mediante GitHub Secrets;
- dead-man's switch externo;
- alerta por email de fallo de GitHub Actions.

Finaliza cuando existe una ejecución manual y una programada correctas, el ping de vida está activo y no hay secretos expuestos.

### Fase 2 — Configuración dinámica y checks propios

- Consolidar `watchdog_services` como fuente de configuración: servicio, proveedor, tipo de check, endpoint, reglas de éxito y periodicidad.
- Runner genérico que lee la configuración; el YAML del workflow deja de listar servicios.
- Incorporar APIs propias y heartbeats de automatizaciones.
- App interna para añadir proyectos sin tocar el workflow.

### Fase 2B — App interna y semáforos

Estado: abierta por decisión del usuario el 2026-07-28.

- Convertir la página suelta de settings en una app interna Next.js.
- Separar claramente control plane, workspaces/tenants y servicios monitorizados.
- Mostrar vista de administración práctica para el usuario owner: todos los servicios accesibles por RLS.
- Persistir el último resultado de cada servicio en `watchdog_service_status`.
- Permitir prueba manual desde la app y escritura del semáforo.
- Mantener claves ocultas por defecto en la interfaz.

### Fase 3 — SSL, dominios y proveedores

- Caducidad de certificados y dominios (la frecuencia diaria es la correcta para esto).
- Render y Vercel solo cuando exista un servicio real que monitorizar.

### Fase 4 — Notificaciones e histórico (condicional)

Solo si el uso lo demuestra necesario:

- histórico de resultados e incidencias;
- notificaciones dedicadas por email, Slack o Telegram;
- administración multi-tenant avanzada con invitaciones, roles y auditoría.

### Fase 5 — Escala y ejecución asíncrona (condicional)

Solo si el volumen lo exige:

- ejecutar checks como trabajos independientes;
- limitar concurrencia para no saturar GitHub Actions, Supabase ni proveedores externos;
- guardar estado por trabajo: pendiente, en curso, correcto, fallido o expirado;
- permitir resultados parciales: un check lento o caído no bloquea la vista de los demás;
- hacer reintentos por servicio, no de toda la tanda;
- separar el resumen de una ejecución global de los resultados individuales.

Esta fase puede no llegar a abrirse. No es un objetivo del producto.

## 9. Fuera del alcance

- Alertas por canal dedicado en el corte actual.
- Latencia como métrica de estado e histórico fino de incidencias.
- Página pública, publicación open source y gestión avanzada de usuarios.
- Colas, workers distribuidos y ejecución masiva asíncrona en el corte actual.
- Detección en tiempo real: cubierta por la escalada a Supabase Pro o monitor dedicado.
