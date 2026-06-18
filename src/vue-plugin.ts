/**
 * vue-plugin.ts – Bun-Plugin für .vue-Single-File-Components.
 *
 * Kompiliert .vue-Dateien on-the-fly via @vue/compiler-sfc.
 * Injiziert HMR-Code für Hot Module Replacement (Vite-kompatibel via import.meta.hot).
 *
 * Pipeline:
 *   .vue source → TS→JS via Bun.Transpiler → parse() → compileScript(inlineTemplate) + compileStyle → ES-Modul + HMR
 *
 * TypeScript-Support: Statt @babel/parser zu verwenden, nutzen wir Bun's nativen
 * Transpiler. Vor compileScript() wird TS aus <script lang="ts">-Blöcken entfernt.
 */

import type { BunPlugin } from "bun";
import { parse, compileScript, compileStyle } from "@vue/compiler-sfc";
import * as compilerDOM from "@vue/compiler-dom";
import { hash } from "node:crypto";
import type { BunzenConfig } from "./config";

/** Bun.Transpiler für TS→JS (nur bei lang="ts") */
const tsTranspiler = new Bun.Transpiler({ loader: "ts" });

/**
 * Entfernt TypeScript aus <script lang="ts">-Blöcken einer .vue-Datei.
 * Bun's nativer Transpiler ersetzt @babel/parser – kein extra Dependency nötig.
 */
function stripTS(source: string): string {
  return source.replace(
    /(<script\b[^>]*?\blang\s*=\s*"ts"[^>]*>)([\s\S]*?)(<\/script>)/gi,
    (_, openTag: string, code: string, closeTag: string) => {
      const jsCode = tsTranspiler.transformSync(code);
      const cleanOpenTag = openTag.replace(/\s*lang\s*=\s*"ts"/gi, "");
      return cleanOpenTag + jsCode + closeTag;
    },
  );
}

export function createVuePlugin(_config: BunzenConfig): BunPlugin {
  return {
    name: "vue",
    setup(build) {
      build.onLoad({ filter: /\.vue$/ }, async (args) => {
        const rawSource = await Bun.file(args.path).text();
        const filename = args.path;

        // TS→JS via Bun's nativen Transpiler (kein Babel nötig)
        const source = stripTS(rawSource);

        const id = hash("sha256", source, "hex").slice(0, 8);

        const { descriptor, errors } = parse(source, { filename });
        if (errors.length > 0) {
          throw new Error(
            `SFC-Parse-Fehler in ${filename}:\n${errors.map((e) => e.message).join("\n")}`,
          );
        }

        const hasScoped = descriptor.styles.some((s) => s.scoped);
        const scopeId = hasScoped ? `data-v-${id}` : undefined;

        // Script + Template inline kompilieren → Render-Funktion hat Zugriff auf setup()-Scope
        const compiledScript = compileScript(descriptor, {
          id,
          inlineTemplate: descriptor.template != null,
          templateOptions: descriptor.template
            ? {
                compiler: compilerDOM,
                compilerOptions: { scopeId },
              }
            : undefined,
        });

        // __scopeId und __hmrId einweben
        let scriptCode = compiledScript.content;

        // Props aus rawSource extrahieren (compileScript mit inlineTemplate
        // generiert keine props-Property, Vue's h() braucht sie aber)
        const extraProps: string[] = [];
        const propsMatch = rawSource.match(/defineProps\s*<\s*\{([^}]*)\}\s*>/s);
        if (propsMatch?.[1]) {
          const propsDecl = [...propsMatch[1].matchAll(/^\s*(\w+)\??\s*:/gm)]
            .map((m) => `${m[1]}: {}`)
            .join(",\n    ");
          if (propsDecl) extraProps.push(`props: {\n    ${propsDecl}\n  }`);
        }

        if (hasScoped) extraProps.push(`__scopeId: "${scopeId}"`);
        extraProps.push(`__hmrId: "${id}"`);

        scriptCode = scriptCode.replace(
          /(export\s+default\s+\{)/,
          `$1\n  ${extraProps.join(",\n  ")},`,
        );

        // Styles kompilieren
        const compiledStyles = descriptor.styles
          .map((s) => compileStyle({ source: s.content, filename, id, scoped: s.scoped }).code)
          .join("\n");

        // ── Styles-Injection (Initial) + HMR-Export ─────────────────────
        const styleCode = compiledStyles
          ? `
/* 🎨 Styles */
export const __styles = ${JSON.stringify(compiledStyles)};

(function() {
  if (typeof document !== "undefined") {
    const el = document.createElement("style");
    el.setAttribute("data-vue-style-id", "${id}");
    el.textContent = ${JSON.stringify(compiledStyles)};
    document.head.appendChild(el);
  }
})();
`
          : "";

        // ── HMR: Vite-kompatibler HMR-Code ──────────────────────────────
        scriptCode = scriptCode.replace(/export default /, `const __hmr_component__ = `);

        const hmrCode = `
/* 🔥 HMR */
if (window.__VUE_HMR_RUNTIME__) {
  window.__VUE_HMR_RUNTIME__.createRecord("${id}", __hmr_component__);
}

if (import.meta.hot) {
  import.meta.hot.accept((newMod) => {
    if (!newMod?.default) return;
    window.__VUE_HMR_RUNTIME__?.reload("${id}", newMod.default);

    // 🎨 Styles patchen: altes <style> ersetzen
    if (newMod.__styles) {
      const oldEl = document.querySelector(\`[data-vue-style-id="${id}"]\`);
      const newEl = document.createElement("style");
      newEl.setAttribute("data-vue-style-id", "${id}");
      newEl.textContent = newMod.__styles;
      if (oldEl) {
        oldEl.replaceWith(newEl);
      } else {
        document.head.appendChild(newEl);
      }
    }
  });
}

export default __hmr_component__;
`;

        const output = `//# sourceURL=${filename}\n` + scriptCode + styleCode + hmrCode;

        return { contents: output, loader: "js" };
      });
    },
  };
}
