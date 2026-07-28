# App interna y settings

La app interna vive en `src/app` y usa una base de datos de control Supabase. Esta app sustituye la pagina HTML preliminar y esta construida con Next.js, React y TypeScript.

## Alcance

Incluido:

- alta, edicion y borrado de servicios Supabase;
- workspaces multi-tenant mediante `watchdog_workspaces`;
- miembros por workspace mediante `watchdog_members`;
- vista `Todos los workspaces` para usuarios con acceso a varios tenants;
- URL del proyecto monitorizado;
- anon/publishable key del proyecto monitorizado;
- path esperado del health check;
- prueba manual desde el navegador;
- semaforo con el ultimo estado conocido del servicio;
- inclusion automatica en el workflow de todos los servicios activos.

Fuera de este corte:

- almacenamiento de `service_role`, tokens privados o `HEALTHCHECKS_PING_URL`;
- dashboard publico;
- historico de resultados;
- notificaciones dedicadas por email, Slack o Telegram;
- administracion avanzada de usuarios y permisos desde la interfaz.

## Flujo de interfaz

La app se organiza como consola interna de administracion:

1. **Control plane**: se configura una vez con la URL y publishable/anon key del proyecto Supabase de control. Estos datos pueden venir de `.env.local` o quedar guardados en `localStorage` del navegador local. La pantalla muestra la conexion como estado operativo, no como formulario principal permanente.
2. **Acceso**: el usuario humano inicia sesion con Supabase Auth. GitHub Actions no usa esta sesion: usa el usuario tecnico `runner`.
3. **Vista principal**: permite elegir `Todos los workspaces` o un workspace concreto. Un usuario ve todos los servicios que RLS le permite leer.
4. **Workspaces**: representan tenants, cuentas o clientes. En este caso inicial: `albertlilith` y `roxiefox`.
5. **Servicios**: cada servicio pertenece siempre a un workspace. El alta y la edicion se hacen desde un panel lateral para evitar confundir conexion, tenant y proyecto monitorizado.
6. **Semaforos**: cada servicio muestra el ultimo estado guardado. El boton de test ejecuta una comprobacion manual y actualiza ese estado.

Las claves se muestran ocultas por defecto en campos `password`. El boton de mostrar solo afecta a la vista local del navegador. No se deben pegar claves privilegiadas.

## Puesta en marcha

1. Crear o elegir un proyecto Supabase para la configuracion de Infra Watchdog.
2. Activar Auth con email/password.
3. Ejecutar `sql/create-watchdog-control-plane.sql`.
4. Instalar dependencias y arrancar la app:

```bash
npm install
npm run dev
```

5. Abrir `http://127.0.0.1:3000`.
6. Introducir la URL y publishable/anon key del proyecto de control si no se han definido en `.env.local`.
7. Crear un usuario Auth para ti y un usuario tecnico `runner`.
8. Iniciar sesion con tu usuario.
9. Crear workspaces desde settings, por ejemplo `albertlilith` y `roxiefox`.
10. Copiar el UUID del usuario `runner` desde Supabase Auth.
11. Insertar el usuario `runner` como miembro `runner` en cada workspace que deba comprobar GitHub Actions.
12. Guardar los servicios Supabase dentro del workspace correspondiente.
13. Crear en GitHub los secrets `WATCHDOG_CONTROL_SUPABASE_URL`, `WATCHDOG_CONTROL_SUPABASE_KEY`, `WATCHDOG_CONTROL_EMAIL` y `WATCHDOG_CONTROL_PASSWORD` con los datos del usuario `runner`.

El SQL es re-ejecutable. Si se corrige una politica o aparece un error de RLS durante la puesta en marcha, vuelve a ejecutar el archivo completo en el SQL Editor.

Ejemplo de alta de miembros desde el SQL Editor:

```sql
insert into public.watchdog_members (workspace_id, user_id, role, label)
values
  (1, 'uuid-del-runner', 'runner', 'github-actions'),
  (2, 'uuid-del-runner', 'runner', 'github-actions')
on conflict (workspace_id, user_id) do update
set role = excluded.role,
    label = excluded.label;
```

Sustituye `1` y `2` por los IDs reales de `watchdog_workspaces`.

Los workspaces pueden llamarse como tus cuentas de Supabase Dashboard (`albertlilith` y `roxiefox`), pero no son usuarios: son tenants internos de Infra Watchdog.
Ahora mismo solo necesitas un usuario humano: el tuyo. El usuario `runner` es tecnico y sirve para que GitHub Actions lea la configuracion sin usar claves privilegiadas.

## Modelo admin actual

No existe aun un superadmin global. La administracion se resuelve de forma simple:

- tu usuario Auth es `owner` de todos los workspaces que quieras administrar;
- al seleccionar `Todos los workspaces`, ves todos los servicios de esos workspaces;
- el usuario tecnico `runner` es miembro `runner` de los mismos workspaces y solo lee servicios y escribe semaforos.

Este modelo cubre el caso actual sin introducir permisos globales prematuros.

## Seguridad

Las tablas `public.watchdog_workspaces`, `public.watchdog_members`, `public.watchdog_services` y `public.watchdog_service_status` tienen RLS activo.

Los miembros `owner` y `editor` pueden leer y modificar servicios. El miembro `runner` puede leer servicios para GitHub Actions y escribir el ultimo semaforo, pero no editar la configuracion.

Las claves admitidas son anon/publishable keys de los proyectos monitorizados. No guardar claves `service_role`, `sb_secret_`, tokens de GitHub, credenciales de base de datos ni URLs de dead-man's switch.

El workflow no usa `service_role`: inicia sesion con el usuario tecnico de Supabase Auth, lee los servicios compartidos y actualiza `watchdog_service_status`.

## DB de control

Puede ser un proyecto Supabase dedicado o uno de los proyectos existentes. Para mantener el sistema simple al inicio, reutilizar uno existente es aceptable: el workflow lo consultara a diario y esa consulta tambien ayuda a mantenerlo activo.

Si en el futuro la configuracion se vuelve critica, se puede mover a un proyecto Supabase dedicado o a otro backend de configuracion. Esa decision no pertenece al corte actual.

## Fase futura propuesta

Abrir una fase de administracion multi-tenant avanzada solo si aparece un caso real con mas usuarios o clientes.

Incluye, si se aprueba:

- tabla de administradores globales (`watchdog_app_admins`) o autorizacion equivalente en `app_metadata`;
- vista de miembros por workspace;
- invitacion, cambio de rol y baja de miembros desde la interfaz;
- auditoria minima de cambios de configuracion;
- separacion clara entre vista de usuario, vista owner y vista admin global;
- historico de resultados e incidentes;
- notificaciones por email dedicado, Slack o Telegram;
- revision completa de RLS antes de activar permisos globales.

No pertenece a la Fase 1 ni bloquea el watchdog diario.
