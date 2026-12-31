import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { build } from "./cli.mjs";
const html = build(readFileSync("tools.csv", "utf8"), "Find a developer tool");
mkdirSync("dist", { recursive: true });
for (const target of ["index.html", "dist/facet-detour.html"]) writeFileSync(target, html);
