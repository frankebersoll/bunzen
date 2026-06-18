import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";

export interface BunzenConfig {
  pages: string;
  layouts: string;
  components: string;
  assets: string;
  output: string;
  dev: { port: number };
  build: { target: "browser" | "bun"; minify: boolean; sourcemap: boolean };
}

const defaults: BunzenConfig = {
  pages: "pages",
  layouts: "src/layouts",
  components: "src/components",
  assets: "assets",
  output: "dist",
  dev: { port: 3000 },
  build: { target: "browser", minify: true, sourcemap: false },
};

function deepMerge<T>(base: T, override: Partial<T>): T {
  const result = { ...base };
  for (const key of Object.keys(override as Record<string, unknown>) as (keyof T)[]) {
    const ov = override[key];
    const bv = base[key];
    if (ov !== undefined && ov !== null) {
      if (
        typeof ov === "object" &&
        !Array.isArray(ov) &&
        typeof bv === "object" &&
        !Array.isArray(bv) &&
        bv !== null
      ) {
        (result as Record<string, unknown>)[key as string] = deepMerge(bv, ov);
      } else {
        result[key] = ov as T[keyof T];
      }
    }
  }
  return result;
}

export function loadConfig(rootDir: string): BunzenConfig {
  const configPath = resolve(rootDir, "bunzen.yaml");
  if (!existsSync(configPath)) return defaults;
  const raw = readFileSync(configPath, "utf-8");
  const user = parse(raw) as Partial<BunzenConfig>;
  return deepMerge(defaults, user);
}
