#!/usr/bin/env node
import { existsSync, realpathSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { catalog, diagnostics, MAX_BYTES } from "./engine.mjs";
import { render } from "./make.mjs";
const read = (name) =>
  readFileSync(new URL(name, import.meta.url), "utf8").replaceAll("\r\n", "\n");

export function build(csv, title = "Find a match") {
  const app = ["engine.mjs", "make.mjs", "ui.mjs"]
    .map((name) =>
      read(name)
        .replace(/^import [^;]+;\s*/gm, "")
        .replace(/^export /gm, ""),
    )
    .join("\n");
  const logic = "/*\n" + read("LICENSE") + "\n*/\n(()=>{\n" + app + "\n})();";
  const css = read("style.css");
  if (/<\/script/i.test(logic) || /<\/style/i.test(css))
    throw Error("Unexpected closing tag in app code.");
  return render(csv, title, logic, css);
}
export function run(args) {
  const [action, input, output, title] = args;
  if (
    !input ||
    (action === "audit" && args.length !== 2) ||
    (action === "build" && (!output || args.length > 4)) ||
    !["audit", "build"].includes(action)
  ) {
    throw Error(
      'Usage: facet-detour audit INPUT.csv | facet-detour build INPUT.csv OUTPUT.html ["Page title"]',
    );
  }
  const info = statSync(input);
  if (!info.isFile() || info.size > MAX_BYTES)
    throw Error("Expected a regular CSV file up to 2 MiB.");
  const csv = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(input));
  if (action === "audit") return JSON.stringify(diagnostics(catalog(csv)), null, 2);
  if (!/\.html?$/i.test(output)) throw Error("Use .html for output.");
  writeFileSync(output, build(csv, title), { flag: "wx" });
  return "Wrote " + output;
}
if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  fileURLToPath(import.meta.url) === realpathSync(resolve(process.argv[1]))
) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
