# Website "SteWa Immobilienverwaltung"

- bun + bunx. Kein node, npm, yarn.
- Deutsche Umlaute erlaubt, auch in Dateinamen.
- UTF-8 für alle Dateien.

## Build

- Build-Toolkit: `bunzen` (in `packages/bunzen/`). Doku: `packages/bunzen/README.md`.
- `bunzen` = Bun-Plugin + CLI. `.md`-DSL → Vue 3 SPA.
- `bunzen.yaml` im Root = Projekt-Konfig.
- `bunfig.toml` registriert `"bunzen"` als Plugin.
- Dev: `bunzen dev`. Build: `bunzen build`.
- Kein `src/dev.ts` oder `src/build.ts` mehr – alles in `bunzen`.

## Projektstruktur

```
stewa-immobilien/
  bunzen.yaml           # Konfig (pages, layouts, components, assets, output)
  bunfig.toml           # Bun-Konfig (plugins = ["bunzen"])
  pages/                # .md-Dateien + index.html
  src/
    layouts/            # .vue Layout-Komponenten
    components/         # .vue Komponenten (auto-import in MDX)
  assets/               # Statische Assets (Bilder, Fonts)
  packages/bunzen/      # Build-Toolkit (Bun-Plugin + CLI)
  dist/                 # Build-Output
```

## bunzen-Package

- Pfad: `packages/bunzen/`
- Install: `cd packages/bunzen && bun link` → `cd ../.. && bun link bunzen`
- Lint: `cd packages/bunzen && bun run lint` (oxfmt + oxlint + tsc)
- Build: `cd packages/bunzen && bun run build` (bunup)
- Doku: `packages/bunzen/README.md`
- Architektur: `packages/bunzen/ARCHITECTURE.md`

## Regeln

- Site-Generierung in `packages/bunzen/README.md` dokumentiert. Bei Änderungen am Build-Prozess MUSS diese Datei aktuell bleiben.
- Architektur-Details in `packages/bunzen/ARCHITECTURE.md`. Bei Änderungen an Plugins, Routing oder HMR MUSS diese Datei aktuell bleiben.

> ! Du startest NIE den Development-Server! Sag mir Bescheid, dann führe ich ihn aus und teste.
