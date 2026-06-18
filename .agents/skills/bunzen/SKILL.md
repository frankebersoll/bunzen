---
name: bunzen
description: >
  Erklärt bunzen: Markdown to Landing Page Generator, DSL, Layouts, Routing und CLI.
  Laden wenn Aufgabe betrifft: .md-Pages schreiben/ändern, Layouts, bunzen.yaml, bunzen-Befehle.
---

Markdown (MDX) → Vue 3 SPA. `bun`/`bunx`.

## CLI

```bash
bunzen init [--force]   # Projekt anlegen
bunzen dev              # Dev-Server localhost:3000 + HMR
bunzen build            # Prod-Build → dist/
```

## Projektstruktur

```
bunzen.yaml       # Konfiguration
bunfig.toml       # plugins = ["bunzen"]
pages/            # .md + index.html
src/layouts/      # .vue Layouts (CamelCase → kebab-case)
src/components/   # .vue Komponenten (auto-import in MDX)
assets/           # Bilder, Fonts
dist/             # Build-Output
```

## Markdown-DSL

Seite = mehrere Sections. Section = YAML-Frontmatter + Slot-Inhalte.

```markdown
<!-- Leerzeile vor Section -->
---
layout: hero          # Pflicht: Name der .vue-Datei in src/layouts/
id: section-id        # optional, für Sprungmarken
propName: value       # weitere Props ans Layout
---
<!-- Leerzeile nach Frontmatter -->
Default-Slot-Inhalt

::slotname

Benannter Slot – MDX erlaubt, Vue-Komponenten nutzbar
```

## Slots

- `::slotname` → benannter Slot
- Text vor erstem `::` → default-Slot
- Slot-Inhalt = MDX (Markdown + `<KomponentenName />`)

## Komponenten in Slots

Alle `.vue` in `src/components/` → auto-import. Kein Import nötig:

```markdown
::right

<Kontaktformular />
```

## Routing

- `pages/index.md` → `/`
- `pages/legal/impressum.md` → `/#/legal/impressum`
- Hash-Router, kein Server-Fallback nötig
- Links: `[Text](legal/impressum.md)` → `/#/legal/impressum`

## Layouts schreiben

```vue
<template>
  <section>
    <slot name="overlay" />
    <slot />
  </section>
</template>

<script setup lang="ts">
defineProps<{ background?: string }>()
</script>
```

Dateiname `Hero.vue` → `layout: hero` in Frontmatter.

## Wichtig für Agenten

- `bunzen dev` NIE starten – Nutzer macht das selbst
- Deutsche Umlaute OK in Dateinamen und Inhalten
- `index.md` = SPA-Einstieg + Router-Konfiguration → nie löschen
- Neue `.md`-Seite in `pages/` → automatisch Route, kein Config-Eintrag nötig
