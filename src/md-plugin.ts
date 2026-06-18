/**
 * md-plugin.ts – Bun-Plugin für .md-Dateien im bunzen-DSL-Format.
 *
 * Self-contained: Enthält Parser, JS-Generator und Plugin-Logik.
 *
 * Pipeline:
 *   1. .md-Datei lesen
 *   2. parseSections() → SectionAst[]
 *   3. Pro Section: Layout-Komponente direkt mit h() aufrufen
 *      → Slot-Inhalte als virtuelle MDX-Module (via mdx-plugin kompiliert)
 *   4. Auto-Import aller .vue-Komponenten aus dem components-Verzeichnis
 *   5. Self-executing: Vue-App erstellen + mounten + HMR
 *
 * Verwendung in HTML:
 *   <script type="module" src="./Index.md"></script>
 */

import type { BunPlugin } from "bun";
import { readdirSync, statSync } from "node:fs";
import { resolve, dirname, basename, relative, join } from "node:path";
import { hash } from "node:crypto";
import { parse } from "yaml";
import { mdxStore, componentRegistry } from "./mdx-plugin";
import type { BunzenConfig } from "./config";

// ═══════════════════════════════════════════════════════════════════════
// Rekursiver .md-Scanner
// ═══════════════════════════════════════════════════════════════════════

type MdFileEntry = {
  /** Pfad relativ zu pages/, ohne .md (z.B. "legal/impressum") */
  routePath: string;
  /** Gültiger JS-Variablenname (z.B. "legal_impressumPage") */
  varName: string;
  /** Import-Pfad relativ zur pages/-Directory (z.B. "./legal/impressum.md") */
  importPath: string;
};

function scanMdFiles(dir: string, baseDir: string): MdFileEntry[] {
  const entries: MdFileEntry[] = [];
  let items: string[];
  try {
    items = readdirSync(dir);
  } catch {
    return entries;
  }

  for (const item of items) {
    const fullPath = join(dir, item);
    let stat;
    try {
      stat = statSync(fullPath);
    } catch {
      continue;
    }

    if (stat.isDirectory()) {
      entries.push(...scanMdFiles(fullPath, baseDir));
    } else if (item.endsWith(".md") && item !== "index.md") {
      const relPath = relative(baseDir, fullPath).replace(/\\/g, "/");
      const routePath = relPath.replace(/\.md$/, "");
      const varName = routePath.replace(/[/-]/g, "_") + "Page";
      const importPath = "./" + relPath;
      entries.push({ routePath, varName, importPath });
    }
  }

  return entries;
}

// ═══════════════════════════════════════════════════════════════════════
// Generatoren
// ═══════════════════════════════════════════════════════════════════════

/**
 * Fehler-Komponente – wird statt der echten Seite ausgeliefert,
 * wenn das Parsen fehlschlägt. So blockiert ein Fehler nicht den Build.
 */
function errorComponent(filePath: string, message: string) {
  const relPath = filePath.replace(/\\/g, "/");
  return {
    contents: `
/* ── Parse-Fehler: ${relPath} ── */
//# sourceURL=${filePath}
const ContentWrapper = {
  render() {
    return h("div", { style: "padding:2rem;color:red;font-family:monospace;white-space:pre-wrap" }, [
      h("strong", null, "⚠️ Fehler in ${relPath}"),
      h("pre", null, ${JSON.stringify(message)}),
    ]);
  },
};
`,
    loader: "js" as const,
  };
}

/**
 * index.md → Self-Executing-Modul mit Router + App-Mounting.
 * Scannt pages/ nach allen .md-Dateien und generiert Routen.
 * index.md selbst wird NICHT importiert, sondern inline als Komponente generiert.
 */
function generateIndexModule(
  filePath: string,
  source: string,
  layoutMap: Record<string, string>,
  config: BunzenConfig,
) {
  const pagesDir = dirname(filePath);

  // Rekursiv alle .md-Dateien finden (außer index.md)
  const mdFiles = scanMdFiles(pagesDir, pagesDir);

  // Andere Seiten importieren
  const imports = mdFiles.map((f) => `import ${f.varName} from "${f.importPath}";`).join("\n");

  // IndexPage-Komponente inline generieren
  const indexComponent = generatePageComponent(filePath, source, layoutMap, config);

  // Routen: / → inline IndexPage, andere → importierte Komponenten
  const otherRoutes = mdFiles
    .map((f) => `  { path: "/${f.routePath}", component: ${f.varName} }`)
    .join(",\n");

  const allRoutes = [`  { path: "/", component: IndexPage }`];
  if (otherRoutes) allRoutes.push(otherRoutes);
  const routeEntries = allRoutes.join(",\n");

  return {
    contents: `
/* ── Generiert von md-plugin.ts (index.md → Self-Executing) ── */
//# sourceURL=${filePath}
import { createApp, defineComponent, h } from "vue";
import { createRouter, createWebHashHistory, RouterView } from "vue-router";

${imports}

/* ── IndexPage (inline) ── */
${indexComponent.contents}

const IndexPage = ContentWrapper;

const routes = [
${routeEntries}
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

const App = defineComponent({
  render() {
    return h(RouterView);
  },
});

/* ── Vue-App mounten ── */
const appEl = document.getElementById("root");
if (!appEl) throw new Error("#root not found");

if (appEl._vueApp) {
  appEl._vueApp.unmount();
}

const app = createApp(App);
app.use(router);
app.mount("#root");
appEl._vueApp = app;

/* 🔥 HMR – preserved aktuelle Route beim Reload */
if (import.meta.hot) {
  import.meta.hot.accept(() => {
    window.__bunzenHmrRoute = router.currentRoute.value?.fullPath || "/";
  });
}
const __hmrRoute = window.__bunzenHmrRoute;
if (__hmrRoute && __hmrRoute !== "/") {
  router.replace(__hmrRoute);
  window.__bunzenHmrRoute = undefined;
}
`,
    loader: "js" as const,
  };
}

/**
 * Andere .md-Dateien → reine Komponente (export default ContentWrapper).
 */
function generatePageComponent(
  filePath: string,
  source: string,
  layoutMap: Record<string, string>,
  config: BunzenConfig,
) {
  const fileHash = hash("sha256", source, "hex").slice(0, 8);
  const isProd = process.env.NODE_ENV === "production";

  // 1. Parse DSL → SectionAst[] (mit möglichen __error__-Sections)
  let sections: SectionAst[];
  try {
    sections = parseSections(source);
  } catch (err: any) {
    if (isProd) throw new Error(`Failed to parse ${filePath}: ${err.message}`);
    return errorComponent(filePath, `Parse-Fehler: ${err.message}`);
  }

  // In Prod alle eingebetteten Fehler-Sections sammeln und Build fehlschlagen lassen
  const errorSections = sections.filter((s) => s.layout === "__error__");
  if (isProd && errorSections.length > 0) {
    const msgs = errorSections
      .map((s) => s.sectionProps.message || s.sectionProps.error)
      .join("\n");
    console.error(`[bunzen build] ${errorSections.length} Fehler in ${filePath}:\n${msgs}`);
    throw new Error(`Build failed with ${errorSections.length} errors in ${filePath}:\n${msgs}`);
  }

  // 2. Pro Section: Slot-Inhalte als virtuelle MDX-Module ablegen
  const layoutImports: string[] = [];
  const layoutImportNames: string[] = [];
  const sectionRenderers: string[] = [];

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i]!;
    const { layout, sectionProps, slots } = section;

    if (layout === "__error__") {
      const line = typeof sectionProps.line === "number" ? sectionProps.line : i + 1;
      const msg = sectionProps.message || "Unbekannter Parse-Fehler";
      sectionRenderers.push(`
/* ── Error Section ${i} (Zeile ${line}) ── */

const Section${i} = defineComponent({
  setup() {
    return () => h("div", {
      style: "padding:2rem;margin:1rem 0;border:3px solid #f44336;background:#ffebee;color:#c62828;font-family:monospace;white-space:pre-wrap;border-radius:8px;box-shadow:0 4px 12px rgba(244,67,54,0.2);"
    }, [
      h("strong", { style: "display:block;margin-bottom:0.5rem;font-size:1.1em;" }, "Fehler in Zeile " + ${line}),
      h("pre", { style: "margin:0.5rem 0;background:#f5f5f5;padding:1rem;border-radius:4px;overflow:auto;" }, ${JSON.stringify(msg)}),
      h("small", { style: "color:#666;display:block;margin-top:0.5rem;" }, "Der Rest der Seite wird weiterhin gerendert.")
    ]);
  }
});
`);
      continue;
    }

    const layoutPath = layoutMap[layout];
    if (!layoutPath) {
      throw new Error(
        `Unknown layout: "${layout}". Available: ${Object.keys(layoutMap).join(", ")}`,
      );
    }

    const layoutName = `Layout_${layout.replace(/-/g, "_")}`;
    if (!layoutImportNames.includes(layoutName)) {
      layoutImports.push(`import ${layoutName} from "${layoutPath}";`);
      layoutImportNames.push(layoutName);
    }

    const slotMdxImports: string[] = [];
    const slotEntries: string[] = [];

    for (const [slotName, slotInfo] of Object.entries(slots)) {
      if (!slotInfo.content) continue;
      const slotId = `${fileHash}-${i}-${slotName}`;
      const rewrittenContent = rewriteMdLinks(slotInfo.content);
      mdxStore.set(slotId, {
        source: rewrittenContent,
        sourcePath: filePath,
        sourceLine: slotInfo.startLine,
      });
      const importName = `Slot_${i}_${slotName.replace(/-/g, "_")}`;
      slotMdxImports.push(`import ${importName} from "virtual:mdx:${slotId}";`);
      slotEntries.push(`${JSON.stringify(slotName)}: () => h(${importName})`);
    }

    // Automatische Attribute für jede Section: id + style (als class) auf <section>-Wrapper
    const layoutPropsStr = JSON.stringify(sectionProps);
    let wrapperAttrsStr = "{}";
    if (sectionProps.id !== undefined || sectionProps.style !== undefined) {
      const attrs: Record<string, unknown> = {};
      if (sectionProps.id !== undefined) attrs.id = sectionProps.id;
      if (sectionProps.style !== undefined) attrs.class = sectionProps.style;
      wrapperAttrsStr = JSON.stringify(attrs);
    }

    sectionRenderers.push(`
/* ── Section ${i} (${layout}) ── */
${slotMdxImports.join("\n")}

const Section${i} = defineComponent({
  inheritAttrs: false,
  setup() {
    return () => h("section", ${wrapperAttrsStr}, h(${layoutName}, ${layoutPropsStr}, {
      ${slotEntries.join(",\n      ")}
    }));
  }
});`);
  }

  const vueImports = getVueComponentImports(config);

  return {
    contents: `
/* ── Generiert von md-plugin.ts ── */
//# sourceURL=${filePath}

/* ── Layout-Komponenten ── */
${layoutImports.join("\n")}

/* ── Auto-imported .vue components ── */
${vueImports}

/* ── MDX-Slot-Inhalte (kompiliert via mdx-plugin) ── */
${sectionRenderers.join("\n")}

const sectionComponents = [${sections.map((_, i) => `Section${i}`).join(", ")}];

/* ── Wrapper-Komponente ── */
const ContentWrapper = defineComponent({
  render() {
    return h("div", null, sectionComponents.map((Comp) => h(Comp)));
  },
});

/* 🔥 HMR – kein accept() → Update bubbled zum Parent (index-Modul) */
if (import.meta.hot) {
  // noop – HMR wird vom index-Modul behandelt
}
`,
    loader: "js" as const,
  };
}

/**
 * Wie generatePageComponent, aber mit export default.
 */
function generatePageModule(
  filePath: string,
  source: string,
  layoutMap: Record<string, string>,
  config: BunzenConfig,
) {
  const result = generatePageComponent(filePath, source, layoutMap, config);
  return {
    contents: `import { defineComponent, h } from "vue";\n${result.contents}\nexport default ContentWrapper;\n`,
    loader: "js" as const,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// DSL-Parser
// ═══════════════════════════════════════════════════════════════════════

type SlotInfo = {
  content: string;
  startLine: number; // 1-basierte Zeilennummer in der .md-Datei
};

type SectionAst = {
  layout: string;
  sectionProps: Record<string, unknown>;
  slots: Record<string, SlotInfo>;
};

function parseSlots(body: string, bodyStartLine: number): Record<string, SlotInfo> {
  const slots: Record<string, SlotInfo> = {};
  const lines = body.split("\n");
  let currentSlot = "default";
  let currentLines: string[] = [];
  let currentSlotStartLine = bodyStartLine;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li]!;
    const absLine = bodyStartLine + li;
    const trimmed = line.trim();
    if (trimmed.startsWith("::") && trimmed.indexOf(" ") === -1 && trimmed.indexOf("\t") === -1) {
      const slotName = trimmed.slice(2).trim();
      const content = currentLines.join("\n").trim();
      if (content || currentSlot === "default") {
        const existing = slots[currentSlot];
        slots[currentSlot] = {
          content: existing ? existing.content + "\n" + content : content,
          startLine: existing ? existing.startLine : currentSlotStartLine,
        };
      }
      currentSlot = slotName || "default";
      if (!slots[currentSlot]) {
        slots[currentSlot] = { content: "", startLine: absLine + 1 };
      }
      currentLines = [];
      currentSlotStartLine = absLine + 1;
      continue;
    }
    currentLines.push(line!);
  }

  const lastContent = currentLines.join("\n").trim();
  if (lastContent || currentSlot === "default" || Object.keys(slots).length === 1) {
    const existing = slots[currentSlot];
    if (existing) {
      slots[currentSlot] = {
        content: existing.content + (lastContent ? "\n" + lastContent : ""),
        startLine: existing.startLine,
      };
    } else {
      slots[currentSlot] = { content: lastContent, startLine: currentSlotStartLine };
    }
  }

  // Leere Slots entfernen (außer default)
  for (const key of Object.keys(slots)) {
    if (key !== "default" && !slots[key]!.content.trim()) delete slots[key];
  }

  return slots;
}

/**
 * Parser für die bunzen Markdown-DSL (ab 2026-06-15).
 * - Bei Parse-Fehlern wird eine __error__-Section eingefügt (für robustes Dev-Erlebnis).
 * - In Prod führen Error-Sections zum Build-Fehlschlag.
 * - Bei Frontmatter-Fehler (YAML, Layout, Leerzeilen) wird bis zum nächsten validen `---` weitergeparst (robust für Dev).
 * - Keine Leerzeilen im Frontmatter.
 * - Vor/nach section-Frontmatter mindestens eine Leerzeile (wird erzwungen, aber Parsing fährt fort).
 * - Optionale Props `id` und `style` werden automatisch als Attribute angewendet.
 */
function parseSections(source: string): SectionAst[] {
  const normalized = source.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  const sections: SectionAst[] = [];
  let i = 0;
  const n = lines.length;

  while (i < n) {
    const trimmed = lines[i]!.trim();
    if (trimmed === "") {
      i++;
      continue;
    }

    if (trimmed === "---") {
      const startLine = i + 1;
      try {
        i++;

        const yamlLines: string[] = [];
        while (i < n && lines[i]!.trim() !== "---") {
          const currentLine = lines[i]!;
          if (currentLine.trim() === "") {
            throw new Error(`Zeile ${i + 1}: Keine Leerzeilen *im* Frontmatter erlaubt.`);
          }
          yamlLines.push(currentLine);
          i++;
        }

        if (i >= n || lines[i]!.trim() !== "---") {
          throw new Error(`Zeile ${startLine}: Unclosed frontmatter.`);
        }

        const yamlStr = yamlLines.join("\n").trim();
        let frontmatter: any = {};
        if (yamlStr) {
          try {
            frontmatter = parse(yamlStr) || {};
          } catch (err: any) {
            throw new Error(`Zeile ${startLine}: Invalid YAML: ${err.message}`);
          }
        }

        if (!frontmatter.layout || typeof frontmatter.layout !== "string") {
          throw new Error(`Zeile ${startLine}: Missing or invalid 'layout' in frontmatter.`);
        }

        const layout = frontmatter.layout;
        const { layout: _layout, ...sectionProps } = frontmatter;

        i++; // schließendes --- überspringen
        const expectedBlankLine = i + 1;

        let afterBlanks = 0;
        while (i < n && lines[i]!.trim() === "") {
          afterBlanks++;
          i++;
        }
        if (afterBlanks < 1) {
          throw new Error(
            `Zeile ${expectedBlankLine}: Mindestens eine Leerzeile nach dem section-Frontmatter erforderlich.`,
          );
        }

        const bodyStartLine = i + 1;
        const bodyLines: string[] = [];
        while (i < n && lines[i]!.trim() !== "---") {
          bodyLines.push(lines[i]!);
          i++;
        }

        if (i < n && lines[i]!.trim() === "---") {
          let trailingBlanks = 0;
          for (let j = bodyLines.length - 1; j >= 0; j--) {
            if (bodyLines[j]!.trim() === "") {
              trailingBlanks++;
            } else {
              break;
            }
          }
          if (trailingBlanks < 1) {
            throw new Error(
              `Zeile ${i + 1}: Mindestens eine Leerzeile vor dem Section-Trenner (---) erforderlich.`,
            );
          }
        }

        const body = bodyLines.join("\n");
        const slots = parseSlots(body, bodyStartLine);

        sections.push({ layout, sectionProps, slots });
      } catch (err: any) {
        // Fehler-Section an Stelle des fehlerhaften Blocks einfügen (statt globaler Fehlerseite)
        sections.push({
          layout: "__error__",
          sectionProps: { message: err.message, line: startLine },
          slots: {},
        });
        // Recovery: so lange parsen, bis exaktes Muster Leerzeile+ --- <frontmatter> --- Leerzeile+ gefunden wird
        while (i < n) {
          const trimmed = lines[i]!.trim();
          if (trimmed === "") {
            let j = i + 1;
            while (j < n && lines[j]!.trim() === "") j++;
            if (j < n && lines[j]!.trim() === "---") {
              // Position auf der Leerzeile vor dem nächsten validen Frontmatter – main loop übernimmt
              break;
            }
          }
          i++;
        }
        continue;
      }
      continue;
    }

    i++;
  }

  if (sections.length === 0) {
    throw new Error(`Zeile 1: No valid sections found in the source document.`);
  }

  return sections;
}

// ═══════════════════════════════════════════════════════════════════════
// Layout-Map: layout-name → Komponenten-Importpfad (aus config)
// ═══════════════════════════════════════════════════════════════════════

/**
 * Scannt das layouts-Verzeichnis nach *.vue-Dateien und baut die Layout-Map.
 * Unterstützt Dateien mit/ohne "Layout"-Suffix (z. B. Hero.vue oder HeroLayout.vue → "hero").
 * CamelCase → kebab-case, Extension und Suffix werden entfernt.
 */
function buildLayoutMap(config: BunzenConfig, rootDir: string): Record<string, string> {
  const layoutsDir = resolve(rootDir, config.layouts);
  const map: Record<string, string> = {};

  let files: string[];
  try {
    files = readdirSync(layoutsDir);
  } catch {
    return map;
  }

  for (const f of files) {
    if (!f.endsWith(".vue")) continue;
    // Hero.vue / HeroLayout.vue → "hero"
    // TwoColumns.vue → "two-columns"
    const base = f.replace(/\.(vue|ts)$/i, "");
    const name = base
      .replace(/(Layout)$/i, "")
      .replace(/([a-z])([A-Z])/g, "$1-$2")
      .toLowerCase();
    map[name] = resolve(layoutsDir, f);
  }

  return map;
}

// ═══════════════════════════════════════════════════════════════════════
// Link-Rewriter: .md-Links → Hash-Router-Links
// ═══════════════════════════════════════════════════════════════════════

/**
 * Rewrites Markdown links pointing to local .md files into vue-router hash links.
 * [Impressum](impressum.md) → [Impressum](/#/impressum)
 * [Text](sub/datei.md)    → [Text](/#/sub/datei)
 */
function rewriteMdLinks(content: string): string {
  return content.replace(/\[([^\]]*)\]\(([^)]+\.md)\)/g, (_match, text, path) => {
    const route = path.replace(/\.md$/, "");
    return `[${text}](/#/${route})`;
  });
}

/** Alle .vue-Dateien im components-Verzeichnis scannen, in componentRegistry registrieren
 *  und Import-Statements generieren. */
function getVueComponentImports(config: BunzenConfig): string {
  const rootDir = process.cwd();
  const compDir = resolve(rootDir, config.components);
  try {
    const files = readdirSync(compDir);
    const lines: string[] = [];
    for (const f of files) {
      if (!f.endsWith(".vue")) continue;
      const name = f.replace(".vue", "");
      const path = resolve(compDir, f);
      componentRegistry.set(name, path);
      lines.push(`import ${name} from "${path}";`);
    }
    return lines.join("\n");
  } catch {
    return "";
  }
}

export function createMdPlugin(config: BunzenConfig): BunPlugin {
  const rootDir = process.cwd();
  const layoutMap = buildLayoutMap(config, rootDir);

  return {
    name: "bunzen-md",
    setup(build) {
      // ── .md-Dateien in pages/ ──
      // index.md → Self-Executing-Modul (Router + App-Mounting)
      // andere   → reine Komponente (export default ContentWrapper)
      build.onLoad({ filter: /pages\/.*\.md$/ }, async (args) => {
        const source = await Bun.file(args.path).text();
        const isIndex = basename(args.path) === "index.md";

        if (isIndex) {
          return generateIndexModule(args.path, source, layoutMap, config);
        }
        return generatePageModule(args.path, source, layoutMap, config);
      });
    },
  };
}
