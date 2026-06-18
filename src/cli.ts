/**
 * cli.ts – bunzen CLI: init, dev, build.
 */

import { initCommand } from "./commands/init";
import { devCommand } from "./commands/dev";
import { buildCommand } from "./commands/build";

const cmd = process.argv[2];
const rootDir = process.cwd();

function printHelp() {
  console.log(`bunzen – Markdown → Website

  bunzen init [--force]   Projekt initialisieren (bunzen.yaml, bunfig.toml, package.json)
  bunzen dev              Dev-Server mit HMR starten
  bunzen build            Production-Build ausführen
`);
}

switch (cmd) {
  case "init":
    await initCommand(rootDir);
    break;
  case "dev":
    await devCommand(rootDir);
    break;
  case "build":
    await buildCommand(rootDir);
    break;
  default:
    printHelp();
    if (cmd) {
      console.error(`\n❌ Unbekanntes Kommando: ${cmd}`);
      process.exit(1);
    }
}
