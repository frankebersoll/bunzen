import { defineConfig, type BunupPlugin } from "bunup";
import { readFileSync, writeFileSync } from "fs";

const shebang: BunupPlugin = {
  name: "shebang",
  hooks: {
    onBuildDone(ctx) {
      ctx.files.forEach((file) => {
        if (file.fullPath.endsWith("cli.js")) {
          const content = readFileSync(file.fullPath, "utf-8");
          if (!content.startsWith("#!")) {
            writeFileSync(file.fullPath, `#!/usr/bin/env bun\n${content}`);
          }
        }
      });
    },
  },
};

const config: ReturnType<typeof defineConfig> = defineConfig({
  entry: ["src/index.ts", "src/cli.ts", "src/mdx-provider.ts", "src/jsx-runtime.ts"],
  minify: true,
  sourcemap: "linked",
  target: "bun",
  exports: true,
  plugins: [shebang],
});

export default config;
