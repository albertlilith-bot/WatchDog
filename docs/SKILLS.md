# Skills del proyecto

## 1. Política

- Plataforma: Codex.
- Seleccionar el mínimo conjunto útil.
- Instalar skills por fase, no colecciones completas.
- Registrar fuente y versión antes de fijarlas en `.agents/skills/`.
- Las skills no sustituyen la documentación oficial ni la validación del código.

## 2. Selección aprobada

| Skill | Fuente | Rol | Fase | Estado |
|---|---|---|---|---|
| `supabase` | `supabase/agent-skills` | Integración general con Supabase | 1+ | Requerida |
| `supabase-postgres-best-practices` | `supabase/agent-skills` | SQL, RLS, seguridad y rendimiento | 1+ | Requerida |
| `vercel:nextjs` | plugin Vercel instalado | App interna Next.js | 2B | Usada |
| `vercel:react-best-practices` | plugin Vercel instalado | Revisión de componentes React | 2B | Usada |
| `vercel:env-vars` | plugin Vercel instalado | Variables de entorno para app interna | 2B | Usada |
| `render-monitor` | `render-oss/skills` | Salud, métricas y logs de Render | 3 | Condicional |
| `render-debug` | `render-oss/skills` | Diagnóstico de incidencias Render | 3 | Condicional |
| `vercel-cli-with-tokens` | `vercel-labs/agent-skills` | Operaciones Vercel con tokens | 3 | Condicional |

## 3. Evaluación por área

### Supabase

- Usar `supabase` para API, configuración, CLI e integración.
- Usar `supabase-postgres-best-practices` para revisar la tabla, permisos y RLS.
- Son compatibles porque cubren capas distintas.
- No instalar el paquete completo.

Instalación prevista para Codex:

```bash
npx skills add supabase/agent-skills \
  --skill supabase \
  --skill supabase-postgres-best-practices \
  -a codex -y
```

### Render y Vercel (Fase 3)

Evaluar el catálogo oficial vigente al abrir la fase y activar solo el subconjunto necesario (`render-monitor`, `render-debug` y, si aplica, una skill específica de Vercel). No instalar los paquetes completos.

### Diseño y frontend

La Fase 2B abre una app interna Next.js para settings, test manual y semáforos.

Skills usadas el 2026-07-28:

- `vercel:nextjs` para estructura App Router.
- `vercel:react-best-practices` para revisar estado, efectos y componentes.
- `vercel:env-vars` para separar configuración local y despliegue.

Se evaluó `vercel:shadcn`, pero no se incorporó shadcn/ui en este corte. La interfaz usa CSS propio y `lucide-react` para iconos. Las skills de diseño o un sistema de componentes completo solo se reevaluarán si la app crece hacia dashboard avanzado.

## 4. Orden por fase

### Fase 1

1. `supabase`
2. `supabase-postgres-best-practices`

### Fase 2

La configuración declarativa y la DB de control quedan cubiertas por:

1. `supabase`
2. `supabase-postgres-best-practices`

### Fase 2B

1. `supabase`
2. `supabase-postgres-best-practices`
3. `vercel:nextjs`
4. `vercel:react-best-practices`
5. `vercel:env-vars`

### Fase 3

Skill oficial del proveedor afectado, mínimo subconjunto.

## 5. Estado de instalación

Instalación realizada el 2026-07-28 desde `supabase/agent-skills` con `skills@1.5.20`. Los hashes quedan fijados en `skills-lock.json`.

| Skill | Versión | Ruta instalada | Validación |
|---|---:|---|---|
| `supabase` | `0.1.2` | `.agents/skills/supabase` | `SKILL.md` leído; changelog oficial revisado |
| `supabase-postgres-best-practices` | `1.1.1` | `.agents/skills/supabase-postgres-best-practices` | `SKILL.md` leído; referencias de privilegios, RLS y primary keys revisadas |

No instalar más skills durante la Fase 1 salvo aprobación explícita.

Las skills `vercel:*` usadas en Fase 2B proceden del plugin instalado en Codex y no se copian dentro de `.agents/skills/`.
