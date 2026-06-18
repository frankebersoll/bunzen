/**
 * commands/build.ts – bunzen build: Production-Build.
 */

import { resolve } from "node:path";
import { existsSync, mkdirSync, cpSync } from "node:fs";
import { loadConfig } from "../config";
import bunzenPlugin from "../index";

export async function buildCommand(rootDir: string): Promise<void> {
  const config = loadConfig(rootDir);

  process.env.NODE_ENV = "production";

  const outDir = resolve(rootDir, config.output);
  if (!existsSync(outDir)) {
    mkdirSync(outDir, { recursive: true });
  }

  // Assets kopieren
  const assetsSrc = resolve(rootDir, config.assets);
  if (existsSync(assetsSrc)) {
    cpSync(assetsSrc, resolve(outDir, config.assets), { recursive: true });
    console.log("✅ Assets kopiert");
  }

  const result = await Bun.build({
    entrypoints: [resolve(rootDir, config.pages, "index.html")],
    outdir: outDir,
    target: config.build.target,
    minify: config.build.minify,
    sourcemap: config.build.sourcemap ? "linked" : "none",
    naming: {
      chunk: "[name].[hash].[ext]",
      asset: "[name].[hash].[ext]",
    },
    plugins: [bunzenPlugin],
  });

  if (!result.success) {
    console.error("❌ Build fehlgeschlagen:");
    for (const log of result.logs) {
      console.error(log);
    }
    process.exit(1);
  }

  console.log("✅ Build abgeschlossen:", outDir);
}
