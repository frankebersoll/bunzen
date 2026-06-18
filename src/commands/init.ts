/**
 * commands/init.ts – bunzen init: Projekt initialisieren.
 */

import { resolve, dirname } from "node:path";
import { existsSync, mkdirSync, writeFileSync, readFileSync, statSync } from "node:fs";
import { Glob } from "bun";

const currentDir = dirname(import.meta.path);
const templatesDir = currentDir.includes("src")
  ? resolve(currentDir, "..", "..", "templates")
  : resolve(currentDir, "..", "templates");

function readTemplate(name: string): string {
  return readFileSync(resolve(templatesDir, name), "utf-8");
}

export async function initCommand(rootDir: string): Promise<void> {
  const force = process.argv.includes("--force");

  // 1. bunzen.yaml
  const configPath = resolve(rootDir, "bunzen.yaml");
  const configExisted = existsSync(configPath);
  if (!configExisted || force) {
    writeFileSync(configPath, readTemplate("bunzen.yaml"), "utf-8");
    console.log("✅ bunzen.yaml " + (configExisted ? "überschrieben" : "erstellt"));
  } else {
    console.log("⏭️  bunzen.yaml existiert bereits (--force zum Überschreiben)");
  }

  // 2. bunfig.toml
  const bunfigPath = resolve(rootDir, "bunfig.toml");
  const bunfigExisted = existsSync(bunfigPath);
  if (!bunfigExisted || force) {
    writeFileSync(bunfigPath, readTemplate("bunfig.toml"), "utf-8");
    console.log("✅ bunfig.toml " + (bunfigExisted ? "überschrieben" : "erstellt"));
  } else {
    console.log("⏭️  bunfig.toml existiert bereits (--force zum Überschreiben)");
  }

  // 3. package.json – Scripts aktualisieren
  const pkgPath = resolve(rootDir, "package.json");
  if (existsSync(pkgPath)) {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
    let changed = false;

    if (!pkg.scripts) pkg.scripts = {};
    if (pkg.scripts.dev !== "bunx bunzen dev") {
      pkg.scripts.dev = "bunx bunzen dev";
      changed = true;
    }
    if (pkg.scripts.build !== "bunx bunzen build") {
      pkg.scripts.build = "bunx bunzen build";
      changed = true;
    }

    if (changed || force) {
      writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf-8");
      console.log("✅ package.json Scripts aktualisiert");
    } else {
      console.log("⏭️  package.json Scripts bereits aktuell");
    }
  }

  // 4. Minimal-Projektstruktur, wenn noch nichts da ist
  const pagesDir = resolve(rootDir, "pages");
  const layoutsDir = resolve(rootDir, "src/layouts");
  const componentsDir = resolve(rootDir, "src/components");
  const assetsDir = resolve(rootDir, "assets");

  const hasPages = existsSync(pagesDir);
  const hasLayouts = existsSync(layoutsDir);

  if (!hasPages || !hasLayouts || force) {
    mkdirSync(pagesDir, { recursive: true });
    mkdirSync(layoutsDir, { recursive: true });
    mkdirSync(componentsDir, { recursive: true });
    mkdirSync(assetsDir, { recursive: true });

    // Templates aus sortierten Unterordnern mit Globs bereitstellen (ohne Rename; static import für stabiles Bundling von await)
    const mappings = [
      { pattern: "pages/**/*", targetDir: pagesDir },
      { pattern: "layouts/**/*", targetDir: layoutsDir },
    ];

    for (const { pattern, targetDir } of mappings) {
      const g = new Glob(pattern);
      for (const relPath of g.scanSync({ cwd: templatesDir })) {
        const srcPath = resolve(templatesDir, relPath);
        if (!statSync(srcPath).isFile()) continue;
        const targetRel = relPath.replace(/^(pages|layouts)\//, "");
        const targetPath = resolve(targetDir, targetRel);
        if (!existsSync(targetPath) || force) {
          writeFileSync(targetPath, readTemplate(relPath), "utf-8");
          console.log(`✅ ${targetRel} (von templates/${relPath})`);
        }
      }
    }
  }

  console.log("\n🚀 bunzen initialisiert! Nächste Schritte:");
  console.log("  - bunzen dev");
  console.log("  - bunzen build");
}
