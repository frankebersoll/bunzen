/**
 * commands/dev.ts – bunzen dev: Dev-Server mit HMR starten.
 */

import { serve } from "bun";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { loadConfig } from "../config";

export async function devCommand(rootDir: string): Promise<void> {
  const config = loadConfig(rootDir);
  const pagesDir = resolve(rootDir, config.pages);
  const indexHtmlPath = resolve(pagesDir, "index.html");

  if (!existsSync(indexHtmlPath)) {
    console.error(`❌ index.html nicht gefunden: ${indexHtmlPath}`);
    process.exit(1);
  }

  const indexHtml = await import(indexHtmlPath).then((mod) => mod.default);

  console.log("🚀 Starte Dev-Server...");
  console.log("Index-HTML:", indexHtml);

  const server = serve({
    port: config.dev.port,
    routes: {
      "/": indexHtml,
    },
    development: {
      hmr: true,
      console: true,
    },
    fetch(req) {
      const url = new URL(req.url);
      if (url.pathname.startsWith("/assets/")) {
        const file = Bun.file(resolve(rootDir, url.pathname.slice(1)));
        if (file.size > 0) return new Response(file);
      }
      return new Response("Not Found", { status: 404 });
    },
  });

  console.log(`\n🌐 Dev-Server: ${String(server.url)}\n`);
}
