# bunzen – Architektur

**Stand: Juni 2026 – Multi-Page-Routing mit vue-router (Hash-basiert)**

## Übersicht

Der Build wandelt `.md`-Dateien im bunzen-DSL-Format in eine Vue 3 Single-Page-Application um. Die Pipeline läuft vollständig im Browser (Dev) bzw. als Static-Site-Build (Prod) – **kein SSR**, **kein Node**.

```
.md-Datei → md-plugin → JS-Modul (h()-Aufrufe + virtuelle MDX-Slots) → mdx-plugin → vue-plugin → Browser
```

Mehrere Seiten werden über `vue-router` als Client-Side-Routes innerhalb einer SPA abgebildet. Jede `.md`-Datei in `pages/` (auch in Unterverzeichnissen) ist automatisch eine Route.

---

## Architektur: Drei Bun-Plugins

### 1. `md-plugin.ts` – DSL → JS (mit h()-Aufrufen)

**Aufgabe:** `.md`-Dateien parsen und direkt JS-Module mit `h()`-Aufrufen generieren.

**Ablauf:**

1. Datei lesen
2. `parseSections()` – zeilenweiser Parser erkennt YAML-Frontmatter-Blöcke (`---`) und `::slotname`-Marker
3. Pro Section: Layout-Komponente direkt via `h(Layout, props, slots)` aufrufen
4. Slot-Inhalte als virtuelle MDX-Module in `mdxStore` ablegen (werden vom mdx-plugin kompiliert)
5. JS-Modul generieren – **zwei Modi**, abhängig vom Dateinamen:

**`index.md` → Self-Executing-Modul:**

- Scannt `pages/` **rekursiv** nach allen `.md`-Dateien (außer `index.md` selbst)
- Generiert `IndexPage`-Komponente **inline** (kein Selbst-Import)
- Importiert alle anderen Seiten als Komponenten
- Konfiguriert `vue-router` mit `createWebHashHistory()`
- Mounted Vue-App auf `#root` mit `RouterView`
- Routen-Beispiele: `pages/legal/impressum.md` → `/#/legal/impressum`

**Andere `.md`-Dateien → Komponenten-Modul:**

- `export default ContentWrapper` (reine Vue-Komponente)
- Wird von `index.md`'s Router als Route-Komponente verwendet

**Fehlerbehandlung:**

- **Dev:** DSL-Parse-Fehler und MDX-Compile-Fehler erzeugen lokale **Fehler-Sections** (`__error__` bzw. `MDXError`-Component) – rote Box mit Zeile, Meldung und Hinweis an der exakten Stelle im Dokument. Der Rest der Seite rendert normal.
- **Recovery:** Bei Frontmatter-Fehler wird bis zum nächsten validen Muster (`Leerzeile+ --- <frontmatter> --- Leerzeile+`) weitergeparst.
- **Konsole:** Beide Fehlerarten werden immer mit `console.error("[bunzen] ...")` geloggt (Datei, Slot, Zeile, Details).
- **Production Build** (`NODE_ENV=production` / `bunzen build`): Fehler werden gesammelt; BuildCommand prüft `result.logs` und schlägt mit `❌` + `process.exit(1)` fehl.

**Ausgabe:** JS-Modul mit gemischten guten + Fehler-Sections (dev) oder harter Abbruch (prod).

### 2. `mdx-plugin.ts` – MDX → JS

**Aufgabe:** MDX-Strings (real oder virtuell) zu JS kompilieren.

**Ablauf:**

- `onResolve`: `virtual:mdx:<id>` → namespace `"virtual-mdx"`
- `onLoad`: MDX aus `mdxStore` lesen (mit `sourceLine` für exakte Zeilennummern), mit `@mdx-js/mdx` kompilieren
- Bei Compile-Fehler: `console.error`, in Prod `throw` (Build-Fehlschlag), in Dev lokalen `MDXError`-Component zurückgeben (rote Box im Slot)
- `outputFormat: "program"`, `jsxImportSource: "bunzen"` → `bunzen/jsx-runtime` (via package.json exports)
- `providerImportSource: "bunzen/mdx-provider"` → registerComponent + useMDXComponents (vermeidet Resolve-Fehler in dist/shared/ nach Bundling mit bunup)
- HMR-Code injizieren (`import.meta.hot.accept`)

**Ausgabe:** JS-Modul mit `export default` (oder MDXError-Component bei Fehler)

**Hinweis (Juni 2026):** Früher wurde `dirname(import.meta.path)` für src-Pfade verwendet. Dies führte nach Minify/Bundling zu falschen Pfaden (`dist/shared/mdx-provider`). Nun werden stabile Package-Subpaths verwendet. Line-Offsets aus `mdxStore.sourceLine` sorgen für korrekte Fehlermeldungen im Original-.md.

### 2b. `mdx-provider.ts` – Komponenten-Provider

**Aufgabe:** Stellt `useMDXComponents()` bereit, das MDX zur Auflösung von JSX-Tags nutzt.

**Ablauf:**

- `componentRegistry` (befüllt von md-plugin) enthält name → Pfad
- `mdx-plugin` generiert `import` + `registerComponent()`-Aufrufe für jede Komponente
- `useMDXComponents()` gibt das registrierte Komponenten-Objekt zurück

### 3. `vue-plugin.ts` – `.vue` SFC → JS

**Aufgabe:** `.vue` Single-File-Components on-the-fly kompilieren.

**Ablauf:**

- `@vue/compiler-sfc`: `parse()` → `compileScript(inlineTemplate)` + `compileStyle(scoped)`
- TS→JS via `Bun.Transpiler`
- **Props-Extraktion:** `defineProps<{...}>()` aus dem TS-Original extrahieren und als `props: {...}` in den `export default` einweben (nötig weil `compileScript` mit `inlineTemplate` keine `props`-Property generiert, Vue's `h()` sie aber braucht)
- Styles: Initial-Injection + HMR-Patching
- HMR: `createRecord` + `reload`

**Ausgabe:** JS-Modul mit `export default`

---

## Routing: index.md + vue-router

`pages/index.html` lädt `./index.md` – der `md-plugin` erkennt am Dateinamen, dass es sich um das Root-Modul handelt, und generiert ein Self-Executing-Modul mit Router.

- **Hash-basiert:** `createWebHashHistory()` → URLs wie `/#/impressum`, `/#/legal/datenschutz`
- **Automatische Erkennung:** Alle `.md`-Dateien in `pages/` werden rekursiv gescannt
- **Neue Seite hinzufügen:** `.md`-Datei in `pages/` (oder Unterverzeichnis) erstellen – wird automatisch erkannt
- **Links zwischen Seiten:** `[Impressum](legal/impressum.md)` im DSL – wird automatisch zu `(/#/legal/impressum)` umgeschrieben
- **Dev-Server:** Kein SPA-Fallback nötig – Hash-Routing funktioniert rein clientseitig
- **Build:** Ein Entrypoint (`pages/index.html`) – `vue-router` übernimmt Client-Side-Routing

---

## jsx-runtime.ts – Vue JSX Bridge

MDX generiert React-artiges JSX (`_jsx("div", { children: "text" })`). Vue's `h()` interpretiert `children` bei Komponenten als Slots – nicht als Props. Die eigene JSX-Runtime fixt das:

- **HTML-Elemente:** `vue/jsx-runtime` (Standard)
- **Komponenten:** `createVNode(type, { ...props, children })` – children als Prop, nicht als Slot

---

## Layouts

Layouts sind Vue SFCs mit `<script setup lang="ts">`. Sie erhalten ihre Props direkt aus dem Frontmatter der Section (ohne `layout`-Feld). Kein Context/Provider nötig.

Namenskonvention: `CamelCase.vue` → `kebab-case` im DSL, `Layout`-Suffix wird entfernt.

| Datei                 | Layout-Name  | Slots                                                  | Besonderheiten                             |
| --------------------- | ------------ | ------------------------------------------------------ | ------------------------------------------ |
| `HeroLayout.vue`      | `hero`       | `default`, `overlay`, `navbar`                         | `background`-Prop für Vollbild-Hintergrund |
| `LeftRightLayout.vue` | `left-right` | `default` (Header), `left`, `right`                    | `image` + `imageSide` Props                |
| `FourTilesLayout.vue` | `four-tiles` | `left-top`, `right-top`, `left-bottom`, `right-bottom` | Harte Icons pro Tile                       |
| `ClaimLayout.vue`     | `claim`      | `default`                                              | Text zentriert                             |
| `FooterLayout.vue`    | `footer`     | `left`, `middle`, `right`                              | Dreispaltig                                |

---

## DSL-Format

```markdown
# Titel

Beschreibung der Website, wird vom Parser ignoriert.

---

layout: hero
background: assets/img/bg.jpg

---

::overlay

# Titel <br /> mit Zeilenumbruch

::navbar

- Link 1
- Link 2

---

layout: left-right
style: dunkel
image: assets/img/bild.jpg
imageSide: left

---

::left

### Überschrift

::right

Text oder HTML...
```

**Regeln:**

- `---` startet/beendet YAML-Frontmatter
- `layout` ist Pflichtfeld
- Vor und nach jedem section-Frontmatter-Block (`--- ... ---`) muss mindestens eine Leerzeile stehen (siehe README.md für strikte Parser-Regeln ab 2026-06-15)
- `::slotname` allein auf einer Zeile = Slot-Wechsel
- Alles vor erstem `::slotname` = Default-Slot
- HTML in Slots muss XML-konform sein (`<br />`, `<input />`)

---

## Dev-Server

```
bunzen dev
```

- `Bun.serve` mit `routes: { "/": indexHtml }`
- `development: { hmr: true }` → automatisches HMR
- Plugins via `bunfig.toml` → `[serve.static] plugins`
- Assets: `fetch()`-Handler für `/assets/*`
- **Hash-Routing:** Kein SPA-Fallback nötig (`/#/impressum`)
- **Fehler:** DSL- und MDX-Fehler werden als **lokale Fehler-Sections/Boxen** an der exakten Stelle gerendert (rote Box mit Zeile/Meldung und Hinweis "Rest der Seite rendert weiter"). Alle Fehler zusätzlich in der Konsole. Dev-Server wird nicht blockiert.

### HMR (Hot Module Replacement)

Bun's HMR arbeitet nach dem **Bubble-up-Prinzip**: Wenn sich ein Modul ändert, wird das Update entlang der Import-Kette nach oben propagiert, bis ein Modul mit `import.meta.hot.accept()` erreicht wird.

**Strategie für Unterseiten-HMR:**

| Modul                                  | `accept()`          | Verhalten                                 |
| -------------------------------------- | ------------------- | ----------------------------------------- |
| Page-Komponenten (`impressum.md` etc.) | **Kein** `accept()` | Update bubbled zum index-Modul            |
| Index-Modul (`index.md`)               | `accept(callback)`  | Fängt alle Updates (eigene + Kind-Module) |

**Ablauf bei Änderung einer Unterseite:**

1. Bun erkennt Dateiänderung (z.B. `impressum.md`)
2. `md-plugin` generiert neues JS-Modul
3. Page-Komponente hat kein `accept()` → Update bubbled zu `index.md`
4. `index.md`'s `accept()`-Callback feuert:
   - Speichert aktuelle Route in `window.__bunzenHmrRoute`
5. Bun ersetzt das `index.md`-Modul (neue Vue-App, neuer Router)
6. Nach dem Mount: Route aus `window.__bunzenHmrRoute` wiederherstellen

**Warum kein `accept()` in Page-Komponenten?**

- `accept()` (mit oder ohne Callback) stoppt die HMR-Propagation
- `vue-router` cached Routen-Komponenten – ein reiner Modul-Tausch ohne Parent-Reload würde die alte Komponenten-Instanz nicht ersetzen
- Der vollständige Reload des index-Moduls stellt sicher, dass alle Imports frisch sind und Vue die neuen Komponenten mountet

**Route-Preservation:**

- `window.__bunzenHmrRoute` überlebt den Modul-Tausch (am `window`-Objekt, nicht Modul-Scope)
- Nach dem Reload wird `router.replace()` zur gespeicherten Route navigiert
- Bei initialem Page-Load ist der Wert `undefined` → kein Redirect

---

## Production Build

```
bunzen build
```

- Setzt `NODE_ENV=production`
- `Bun.build` mit `pages/index.html` als Entrypoint + Plugins (`bunzenPlugin`)
- `buildCommand` prüft `result.logs` auf DSL/MDX/Parse-Fehler → sammelt, loggt und führt zu `❌ Build fehlgeschlagen` + `process.exit(1)` (auch wenn `result.success` true bleibt)
- `naming` mit `[name].[hash].[ext]`; `index.[hash].html` → `index.html`
- Assets nach `dist/assets/`
- Output: `dist/index.html` + gehashte Assets (bei Fehlern kein Output, Build schlägt fehl)

---

## Abhängigkeiten

| Paket                    | Zweck                             |
| ------------------------ | --------------------------------- |
| `@mdx-js/mdx`            | MDX-Kompilierung                  |
| `@vue/compiler-sfc`      | `.vue`-Parsing & Kompilierung     |
| `vue`                    | Runtime (Browser)                 |
| `vue-router`             | Client-Side-Routing (Hash-Mode)   |
| `yaml`                   | Frontmatter-Parsing               |
| `remark-frontmatter`     | YAML in MDX                       |
| `remark-mdx-frontmatter` | YAML → `export const frontmatter` |

---

## Package-Build mit bunup

Gebaut wird mit [bunup](https://bunup.dev/) – einem auf Bun's nativem Bundler basierenden Build-Tool für TypeScript-Libraries.

**Konfiguration:** `packages/bunzen/bunup.config.ts`

- `entry: "index.ts"` – Single Entrypoint
- `format: ["esm"]` – ESM-Only (Bun-Projekt)
- `plugins: [exports(), unused()]` – automatische package.json-Exports + Dependency-Checks
- `minify: true`, `sourcemap: "linked"`, `target: "bun"`

**Scripts:**

| Script      | Befehl          | Zweck                         |
| ----------- | --------------- | ----------------------------- |
| `build`     | `bunup`         | Production-Build nach `dist/` |
| `dev`       | `bunup --watch` | Watch-Mode für Entwicklung    |
| `typecheck` | `tsc --noEmit`  | Reiner Type-Check             |

**Output:** `dist/index.js` + `dist/index.d.ts` + `dist/index.js.map`

**Automatische package.json-Exports:** Das `exports`-Plugin von bunup setzt `module`, `types`, `exports` und `files` automatisch – keine manuelle Pflege nötig.

**tsconfig.json:** `isolatedDeclarations: true` für schnelle `.d.ts`-Generierung durch bunup.

---

## Package-Struktur

```
packages/bunzen/
  package.json
  tsconfig.json
  bunup.config.ts
  schema.json           # JSON-Schema für bunzen.yaml
  templates/
    bunzen.yaml         # Template für "bunzen init"
    bunfig.toml         # Template für Bun-Konfig
    index.html          # Template Entrypoint
    index.md            # Template Startseite
    HeroLayout.vue      # Template Layout
    LeftRightLayout.vue
    FooterLayout.vue
  src/
    index.ts            # Bun-Plugin (kombiniert md + mdx + vue)
    cli.ts              # CLI-Router (dispatch zu commands/)
    config.ts           # bunzen.yaml laden + Defaults
    md-plugin.ts        # .md → JS (Parser + Router-Generator)
    mdx-plugin.ts       # MDX → JS
    vue-plugin.ts       # .vue → JS
    jsx-runtime.ts      # Vue JSX Bridge
    mdx-provider.ts     # MDX Komponenten-Provider
    commands/
      init.ts           # bunzen init
      dev.ts            # bunzen dev
      build.ts          # bunzen build
```
