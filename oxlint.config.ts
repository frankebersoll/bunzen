import { defineConfig } from "oxlint";

const config: ReturnType<typeof defineConfig> = defineConfig({
  ignorePatterns: ["repos/**"],
  options: {
    typeAware: true,
    typeCheck: true,
  },
});

export default config;
