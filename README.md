# bunzen – Markdown → Website

Leichtgewichtiger, opinionated Landing-Page-Generator. Schreibe Markdown, bekomme eine Vue 3 SPA.

## Quickstart

```bash
cd packages/bunzen && bun link
cd ../.. && bun link bunzen
bunzen init --force
bunzen dev
```

Öffne `http://localhost:3000`. Fertig.

## Projektstruktur

Nach `bunzen init` sieht dein Projekt so aus:

```
mein-projekt/
  bunzen.yaml           # Konfiguration
  bunfig.toml           # Bun-Konfig (plugins = ["bunzen"])
  pages/                # .md-Dateien + index.html
  src/
    layouts/            # .vue Layout-Komponenten
    components/         # .vue Komponenten (auto-import in MDX)
  assets/               # Statische Assets (Bilder, Fonts)
  dist/                 # Build-Output
```

## Konfiguration

`bunzen.yaml` im Projekt-Root:

```yaml
pages: pages
layouts: src/layouts
components: src/components
assets: assets
output: dist
dev:
  port: 3000
build:
  target: browser
  minify: true
  sourcemap: false
```

## Markdown-DSL

Jede `.md`-Datei besteht aus **Sections**. Eine Section beginnt mit YAML-Frontmatter (`---`), das ein Layout und Props definiert. Der Body enthält **Slots** – benannte Inhaltsbereiche, die das Layout befüllen.

### Formatierungsregeln für Sections

```md
# Titel

<!-- Ignorierter Head-Teil -->

## <!-- \n+ (Mindestens 1 Leerzeile) -->

layout: <layout> # Pflichtfeld, verweist auf ein .vue-Layout
id: <id> # optional, für Sprungmarken
key: value # weitere Props für das Layout
--- # keine Leerzeilen innerhalb Frontmatter

<!-- \n+ (Mindestens 1 Leerzeile) -->
<Section-Inhalt>
<!-- \n+ (Mindestens 1 Leerzeile) -->
---
layout: <layout>   # nächste Section
(...)
```

### Beispiel

```markdown
# Seiten-Titel

## Layouts

(Beschreibung der Layouts, damit LLMs diese erzeugen / aktualisieren können)

## Styles

(Beschreibung der globalen CSS-Styles, damit LLMs diese erzeugen / aktualisieren können)

---

layout: hero
background: assets/img/header.jpg

---

::overlay

# Willkommen

Mein toller Untertitel

::navbar

- Link 1
- Link 2
```

- `layout` (Pflicht): Name des Layouts – entspricht einer `.vue`-Datei in `src/layouts/`
- Alle anderen Frontmatter-Felder werden als **Props** an die Layout-Komponente übergeben
- `::slotname` definiert einen benannten Slot. `::default` oder Text ohne `::`-Marker landet im Default-Slot
- Slots enthalten **MDX** – Markdown mit Vue-Komponenten

### Links zwischen Seiten

Links auf andere `.md`-Dateien werden automatisch in Hash-Router-Links umgewandelt:

```markdown
[Impressum](legal/impressum.md) → /#/legal/impressum
```

### Komponenten in MDX

Alle `.vue`-Dateien in `src/components/` stehen automatisch in MDX-Slots zur Verfügung – kein Import nötig:

```markdown
::right

<Kontaktformular />
```

### Layouts

Layouts sind `.vue`-Komponenten in `src/layouts/`. Namenskonvention:
CamelCase → kebab-case, optionales `Layout`-Suffix wird entfernt.

Ein Layout definiert Slots via `<slot name="...">`. Props werden aus dem YAML-Frontmatter übergeben.

### Routing

`pages/index.md` ist der Einstiegspunkt. Alle `.md`-Dateien in `pages/` (rekursiv) werden automatisch Routen:

- `pages/index.md` → `/`
- `pages/legal/impressum.md` → `/#/legal/impressum`

Hash-basiertes Routing (`createWebHashHistory`) – kein Server-Fallback nötig.

## CLI

```bash
bunzen init [--force]   # Projekt initialisieren
bunzen dev              # Dev-Server mit HMR
bunzen build            # Production-Build (minified, hashed)
```

## Dev vs Build

|        | Dev                    | Build          |
| ------ | ---------------------- | -------------- |
| Server | `Bun.serve` + HMR      | Static files   |
| Fehler | Rote Fehler-Komponente | Harter Abbruch |
| Output | `localhost:3000`       | `dist/`        |

## Contribute

### Architektur

Drei Bun-Plugins, gebündelt unter einem Namen:

| Plugin       | Aufgabe                                           |
| ------------ | ------------------------------------------------- |
| `md-plugin`  | `.md`-DSL parsen → JS mit `h()`-Aufrufen + Router |
| `mdx-plugin` | MDX-Strings (real/virtuell) → JS kompilieren      |
| `vue-plugin` | `.vue`-SFC → JS (TS→JS via Bun.Transpiler)        |

Pipeline:

```
.md → md-plugin → JS (h()-Aufrufe + virtuelle MDX-Slots)
                       ↓
                  mdx-plugin → JS (kompiliert)
                       ↓
                  vue-plugin → JS (SFC)
                       ↓
                  Browser (SPA mit vue-router, Hash-basiert)
```

### Projektstruktur (Package)

```
packages/bunzen/
  package.json
  tsconfig.json
  bunup.config.ts
  schema.json           # JSON-Schema für bunzen.yaml
  templates/
    bunzen.yaml         # Template für "bunzen init"
  src/
    index.ts            # Bun-Plugin (kombiniert md + mdx + vue)
    cli.ts              # CLI (init/dev/build)
    config.ts           # bunzen.yaml laden + Defaults
    md-plugin.ts        # .md → JS (Parser + Router-Generator)
    mdx-plugin.ts       # MDX → JS
    vue-plugin.ts       # .vue → JS
    jsx-runtime.ts      # Vue JSX Bridge
    mdx-provider.ts     # MDX Komponenten-Provider
```

### Build-Toolchain

- **bunup** – Build (`bun run build`)
- **oxlint** – Linting (`bun run lint`)
- **oxfmt** – Formatierung (`bun run fmt`)
- **tsc** – Type-Check (`bun run typecheck`)

### Install (lokal)

```bash
cd packages/bunzen && bun link
cd ../.. && bun link bunzen
```
