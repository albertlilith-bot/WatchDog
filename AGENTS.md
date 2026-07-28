# AGENTS.md

## Plataforma

Este repositorio se desarrolla con **Codex**.

## Lectura obligatoria

Antes de planificar o editar:

1. `PRODUCT.md`
2. `ARCHITECTURE.md`
3. `docs/SKILLS.md`
4. `HANDOFF.md`
5. `README.md`

## Propiedad de la información

- `PRODUCT.md`: producto, checks, alertas y fases.
- `ARCHITECTURE.md`: arquitectura, stack aprobado, límites técnicos y modelo de datos.
- `docs/SKILLS.md`: selección, uso e instalación de skills.
- `HANDOFF.md`: estado real, riesgos y siguiente tarea.
- `README.md`: introducción y puesta en marcha (incluye nombres de secrets).

Cada dato vive en un solo documento. No duplicar contenido; referenciar.

## Alcance actual

Implementar únicamente la fase activa indicada en `HANDOFF.md`.

La visión del producto no autoriza a adelantar fases. La Fase 4 (persistencia y vista) es condicional: no existe hasta que se apruebe explícitamente.

## Uso de skills

- Revisar `docs/SKILLS.md` antes de cada tarea.
- Usar solo skills aprobadas para la fase y capa afectadas.
- Para Supabase, aplicar las skills oficiales seleccionadas.
- Para Render o Vercel (Fase 3), evaluar primero su paquete oficial y activar solo el subconjunto necesario.
- La única interfaz aprobada ahora es la página interna preliminar de settings. No instalar skills de diseño ni frontend para ella.
- No instalar skills de forma masiva.
- No copiar skills al repositorio sin registrar fuente y versión en `docs/SKILLS.md`.

## Reglas permanentes

- Menos es más.
- No añadir funcionalidades fuera de la fase activa.
- No guardar claves, tokens o credenciales en Git.
- No usar claves `service_role` para los health checks.
- No consultar tablas de negocio.
- Las comprobaciones serán de solo lectura por defecto.
- Un fallo no debe detener las demás comprobaciones.
- La latencia es dato informativo, nunca criterio de estado.
- No añadir dependencias sin una necesidad demostrable.
- No cambiar el stack sin actualizar `ARCHITECTURE.md`.
- No convertir documentación futura en implementación parcial.
- La página de settings no es dashboard, histórico ni vista pública.

## Fase 1: GitHub Actions

El workflow debe:

- soportar `workflow_dispatch`;
- ejecutarse una vez al día;
- usar `permissions: contents: read`;
- leer servicios activos desde la DB de control;
- aislar fallos recorriendo todos los servicios antes de fallar el job;
- leer credenciales únicamente desde GitHub Secrets;
- usar `curl` y `jq`;
- aplicar timeout y reintentos;
- mostrar proyecto, código HTTP y latencia;
- validar la respuesta esperada, no solo el código HTTP;
- hacer ping al dead-man's switch al final de cada ejecución (`if: always()`), omitiéndolo sin error si el secret no existe;
- no imprimir secretos;
- no escribir en Supabase.

## Cierre de tarea

Antes de terminar:

1. Validar sintaxis y comportamiento.
2. Revisar nombres de secrets.
3. Revisar SQL, RLS y permisos.
4. Comprobar que no hay secretos en el diff.
5. Revisar `git diff` y `git status`.
6. Actualizar `HANDOFF.md`.
7. Detenerse al completar la fase solicitada.
