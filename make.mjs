import { catalog } from "./engine.mjs";
const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function render(csv, title, logic, style) {
  const { items } = catalog(csv);
  title = title.trim();
  if (!title || title.length > 100) throw Error("Use a title of 1–100 characters.");
  const pack = JSON.stringify({ csv, title }).replaceAll("<", "\\u003c");
  const simple = items
    .map(
      (row) =>
        "<article><h2>" +
        (row.url
          ? '<a rel="noreferrer" href="' + esc(row.url) + '">' + esc(row.name) + "</a>"
          : esc(row.name)) +
        "</h2><p>" +
        esc(row.summary) +
        "</p></article>",
    )
    .join("\n");
  const end = "<" + "/script>";
  return [
    "<!doctype html>",
    '<html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'\">",
    '<meta name="referrer" content="no-referrer"><title>' + esc(title) + "</title>",
    '<style id="style">' + style + "</style></head><body>",
    '<main id="initial"><h1>' +
      esc(title) +
      '</h1><section class="grid">' +
      simple +
      "</section></main>",
    '<script type="application/json" id="data">' + pack + end,
    '<script id="logic">' + logic + end,
    "</body></html>",
    "",
  ].join("\n");
}
