import type { BunPlugin } from "bun";
import { loadConfig } from "./config";
import { createMdPlugin } from "./md-plugin";
import { createMdxPlugin } from "./mdx-plugin";
import { createVuePlugin } from "./vue-plugin";

const config = loadConfig(process.cwd());

const mdPlugin = createMdPlugin(config);
const mdxPlugin = createMdxPlugin(config);
const vuePlugin = createVuePlugin(config);

const bunzenPlugin: BunPlugin = {
  name: "bunzen",
  setup(build) {
    mdPlugin.setup(build);
    mdxPlugin.setup(build);
    vuePlugin.setup(build);
  },
};

export default bunzenPlugin;
