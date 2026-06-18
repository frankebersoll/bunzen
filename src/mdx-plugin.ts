import type { BunPlugin } from "bun";
import { hash } from "node:crypto";
import { compile } from "@mdx-js/mdx";
import remarkFrontmatter from "remark-frontmatter";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import type { BunzenConfig } from "./config";

/**
 * Package-Subpath-Imports via exports in package.json.
 * jsxImportSource: "bunzen" → "bunzen/jsx-runtime"
 * providerPath: "bunzen/mdx-provider" → registerComponent + useMDXComponents
 * Funktioniert unabhängig von Build-Output (kein dist/shared/-Problem mehr).
 */
const jsxImportSource = "bunzen";
const providerPath = "bunzen/mdx-provider";

/**
 * Geteilter Speicher für MDX-Sourcen zwischen md-plugin und mdx-plugin.
 * md-plugin speichert { source, sourcePath } pro Section, mdx-plugin liest sie in onLoad.
 */
export const mdxStore: Map<string, { source: string; sourcePath: string; sourceLine: number }> =
  new Map();

/**
 * Geteilte Registry für Komponenten, die in MDX-Slot-Inhalten verfügbar sind.
 * md-plugin registriert .vue-Komponenten aus dem components-Verzeichnis,
 * mdx-plugin injected sie als `components`-Prop in den MDX-Compiler.
 */
export const componentRegistry: Map<string, string> = new Map();

/** Generiert Import-Statements + registerComponent()-Aufrufe für alle registrierten Komponenten. */
function getComponentImports(providerPath: string): string {
  const lines = [`import { registerComponent } from "${providerPath}";`];
  for (const [name, path] of componentRegistry) {
    lines.push(
      `import _cmp_${name} from "${path}";`,
      `registerComponent("${name}", _cmp_${name});`,
    );
  }
  return lines.join("\n");
}

/** HMR-Code für eine MDX-Komponente generieren.
 *  Ersetzt `export default function MDXContent` durch HMR-fähige Version. */
function injectHmr(id: string, compiledStr: string): string {
  // export default function MDXContent → const __hmr_component__ = function MDXContent
  const replaced = compiledStr.replace(
    /export default function (\w+)/,
    `const __hmr_component__ = function $1`,
  );
  return (
    replaced +
    `
/* 🔥 HMR */
__hmr_component__.__hmrId = "${id}";

if (window.__VUE_HMR_RUNTIME__) {
  window.__VUE_HMR_RUNTIME__.createRecord("${id}", __hmr_component__);
}

if (import.meta.hot) {
  import.meta.hot.accept((newMod) => {
    if (!newMod?.default) return;
    window.__VUE_HMR_RUNTIME__?.reload("${id}", newMod.default);
  });
}

export default __hmr_component__;
`
  );
}

export function createMdxPlugin(_config: BunzenConfig): BunPlugin {
  /** Gemeinsame MDX-Compile-Options */
  const mdxCompileOptions = {
    outputFormat: "program" as const,
    elementAttributeNameCase: "html" as const,
    jsxImportSource,
    providerImportSource: providerPath,
    remarkPlugins: [remarkFrontmatter, remarkMdxFrontmatter],
  };

  return {
    name: "mdx",
    setup(build) {
      // ── Virtuelle MDX-Module (von md-plugin via mdxStore) ──
      build.onResolve({ filter: /^virtual:mdx:/ }, (args) => ({
        path: args.path,
        namespace: "virtual-mdx",
      }));

      build.onLoad({ filter: /.*/, namespace: "virtual-mdx" }, async (args) => {
        const id = args.path.replace("virtual:mdx:", "");
        const entry = mdxStore.get(id);
        if (!entry) throw new Error(`Virtual MDX not found: ${id}`);

        let compiledStr: string;
        try {
          compiledStr = String(await compile(entry.source, mdxCompileOptions));
        } catch (err: any) {
          // MDX-Fehler lokal als Error-Component rendern (wie DSL-__error__-Sections). Immer in Konsole, in Prod Fehlschlag.
          const offset = entry.sourceLine - 1;
          const msg = err.message.replace(
            /\((\d+):(\d+)-(\d+):(\d+)\)/g,
            (_: string, l1: string, c1: string, l2: string, c2: string) =>
              `(${Number(l1) + offset}:${c1}-${Number(l2) + offset}:${c2})`,
          );
          const errorMsg = `MDX error in ${entry.sourcePath} [slot:${id}] at line ${entry.sourceLine}+:\n${msg}`;
          console.error(`[bunzen] ${errorMsg}`);
          if (process.env.NODE_ENV === "production") {
            throw new Error(errorMsg);
          }
          const errorJS = `import { defineComponent, h } from "vue";

const MDXError = defineComponent({
  setup() {
    return () => h("div", {
      style: "padding:2rem;margin:1rem 0;border:3px solid #f44336;background:#ffebee;color:#c62828;font-family:monospace;white-space:pre-wrap;border-radius:8px;box-shadow:0 4px 12px rgba(244,67,54,0.2);"
    }, [
      h("strong", { style: "display:block;margin-bottom:0.5rem;font-size:1.1em;" }, "⚠️ MDX Compile Error"),
      h("pre", { style: "margin:0.5rem 0;background:#f5f5f5;padding:1rem;border-radius:4px;overflow:auto;" }, ${JSON.stringify(errorMsg)}),
      h("small", { style: "color:#666;display:block;margin-top:0.5rem;" }, "Slot konnte nicht kompiliert werden. Syntax bei der angegebenen Zeile prüfen.")
    ]);
  }
});

export default MDXError;
`;
          return {
            contents: errorJS,
            loader: "js",
          };
        }
        const sourceUrlComment = `//# sourceURL=${entry.sourcePath} [slot:${id}]\n`;
        return {
          contents:
            sourceUrlComment +
            getComponentImports(providerPath) +
            "\n" +
            injectHmr(id, compiledStr),
          loader: "js",
        };
      });

      // ── Reale .mdx-Dateien ──
      build.onLoad({ filter: /\.mdx$/ }, async (args) => {
        const source = await Bun.file(args.path).text();
        const id = hash("sha256", source, "hex").slice(0, 8);

        const compiledStr = String(await compile(source, mdxCompileOptions));
        return {
          contents:
            `//# sourceURL=${args.path}\n` +
            getComponentImports(providerPath) +
            "\n" +
            injectHmr(id, compiledStr),
          loader: "js",
        };
      });
    },
  };
}
