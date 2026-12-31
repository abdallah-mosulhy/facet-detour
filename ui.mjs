import { catalog, solve, MAX_BYTES, diagnostics } from "./engine.mjs";
import { render } from "./make.mjs";
const by = (id) => document.getElementById(id);
const node = (tag, text = "", css = "") => {
  const n = document.createElement(tag);
  n.textContent = text;
  n.className = css;
  return n;
};
const button = (text, fn, css = "") => {
  const b = node("button", text, css);
  b.onclick = fn;
  return b;
};
const original = JSON.parse(by("data").textContent);
const shell = node("main");
shell.innerHTML =
  '<header><div class="brand"><svg aria-hidden="true" width="34" height="34" viewBox="0 0 34 34"><rect width="34" height="34" rx="10" fill="#114943"/><path d="M10 25V10m0 11c0-7 13-2 13-10" stroke="#fefbee" stroke-linecap="round" stroke-width="3" fill="none"/><circle cx="23" cy="10" r="4" fill="#ffb667"/></svg>Facet Detour</div><button id="custom" aria-controls="builder" aria-expanded="false">Build your own ↗</button></header>' +
  '<section id="builder" hidden><h2>Make a finder from a CSV</h2><p>Use name, summary and url (links can be blank). Add filter columns and separate values with |. Optional demo and keywords columns are supported. UTF-8, up to 2 MiB.</p><div class="actions"><button id="sample">Get example CSV</button><label class="upload">Open CSV<input type="file" id="local" accept=".csv,text/csv"></label><button id="restore">Restore original</button></div>' +
  '<div class="save"><label for="heading">Page title</label><input id="heading" maxlength="100"><button id="download" class="solid">Save finder ↓</button></div><p>Files stay in this tab. The HTML contains every row and keyword, even when filtered. Check links and remove private data before sharing.</p><output id="notice"></output></section>' +
  '<h1 id="title" dir="auto"></h1><p class="lead">Filter the list. If nothing fits, see the fewest changes that bring results back.</p>' +
  '<section class="controls" aria-label="Filters"><div class="search"><svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></g></svg><input type="search" dir="auto" id="q" maxlength="160" placeholder="Search by keyword" aria-label="Search"></div><div id="filters"></div>' +
  '<div class="foot"><span>Lock a choice to keep it in every suggestion.</span><div class="actions"><button class="text" id="conflict">Try a conflict</button><button class="text" id="reset">Reset all</button></div></div></section>' +
  '<div class="summary"><h2 id="total" role="status" tabindex="-1"></h2><div id="hint"></div></div><section id="cards" class="grid"></section><div id="more"></div>' +
  '<footer><span>Built with <a href="https://github.com/abdallah-mosulhy/facet-detour" rel="noreferrer">Facet Detour</a></span><span>Works offline · Links open external sites</span></footer>';
by("initial").replaceWith(shell);
let data,
  csv,
  choices,
  locks,
  fields,
  gap,
  readId = 0;
const query = by("q");
function clearAll() {
  choices = data.labels.map(() => "");
  locks = new Set();
  query.value = "";
}
function lockButton(i) {
  return button(
    "Lock",
    () => {
      if (locks.has(i)) locks.delete(i);
      else locks.add(i);
      paint();
    },
    "lock",
  );
}
const searchLock = lockButton(-1);
query.after(searchLock);
function load(text, title) {
  const next = catalog(text);
  data = next;
  csv = text;
  by("heading").value = title;
  document.title = by("title").textContent = title;
  clearAll();
  by("filters").replaceChildren();
  fields = data.labels.map((name, i) => {
    const wrap = node("div"),
      label = node("label", name),
      select = node("select"),
      pin = lockButton(i),
      row = node("div", "", "line");
    label.htmlFor = select.id = "choice" + i;
    select.append(new Option("Any", ""));
    for (const v of data.options[i]) select.append(new Option(v, v));
    select.onchange = () => {
      choices[i] = select.value;
      if (!select.value) locks.delete(i);
      paint();
    };
    row.append(select, pin);
    wrap.append(label, row);
    by("filters").append(wrap);
    return { pin, select };
  });
  gap = diagnostics(data).pairs[0];
  by("conflict").hidden = !gap;
  paint();
}
function pinState(pin, i) {
  const on = locks.has(i);
  pin.textContent = on ? "Locked" : "Lock";
  pin.setAttribute("aria-label", "Lock " + (i < 0 ? "search" : data.labels[i]));
  pin.setAttribute("aria-pressed", String(on));
  pin.disabled = i === -1 ? !query.value.trim() : !choices[i];
}
function card(item) {
  const el = node("article"),
    tags = node("div", "", "tags");
  for (const v of item.values[0]) tags.append(node("span", v));
  const name = node("h3", item.name),
    summary = node("p", item.summary);
  name.dir = summary.dir = "auto";
  el.append(tags, name, summary);
  const info = node("dl");
  for (let i = 1; i < data.labels.length; i++) {
    info.append(node("dt", data.labels[i]), node("dd", item.values[i].join(" · ")));
  }
  if (info.children.length) el.append(info);
  const links = node("div", "", "links");
  for (const [url, label] of [
    [item.url, item.url.startsWith("https://github.com/") ? "GitHub ↗" : "Open link ↗"],
    [item.demo, "Live demo ↗"],
  ]) {
    if (!url) continue;
    const a = node("a", label);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", label + " for " + item.name);
    links.append(a);
  }
  if (links.children.length) el.append(links);
  return el;
}
function detour({ drop, count, example }) {
  const el = node("article", "", "plan");
  el.append(
    node("span", count === 1 ? "1 match" : count + " matches", "badge"),
    node("h3", "Remove"),
  );
  for (const i of drop)
    el.append(
      node(
        "div",
        i < 0 ? "Search · " + query.value : data.labels[i] + " · " + choices[i],
        "criterion",
      ),
    );
  el.append(
    node("p", "Example — " + example),
    button(
      "Apply change →",
      () => {
        for (const i of drop)
          if (i < 0) query.value = "";
          else choices[i] = "";
        paint();
        by("total").focus();
      },
      "solid",
    ),
  );
  return el;
}
function paint() {
  const { matches, counts, alternatives, minimum, suggest, worst } = solve(
    data,
    choices,
    query.value,
    locks,
  );
  fields.forEach(({ pin, select }, i) => {
    pinState(pin, i);
    for (const opt of select.options)
      if (opt.value) opt.text = opt.value + " (" + (counts[i].get(opt.value) || 0) + ")";
    select.value = choices[i];
    select.classList.toggle("active", !!choices[i]);
  });
  by("conflict").hidden = !gap || !!query.value || choices.some(Boolean);
  pinState(searchLock, -1);
  const hint = by("hint"),
    cards = by("cards"),
    more = by("more");
  hint.replaceChildren();
  cards.replaceChildren();
  more.replaceChildren();
  by("total").textContent = matches.length
    ? matches.length + " of " + data.items.length + " results"
    : "No exact matches";
  if (matches.length && suggest !== null) {
    hint.append(
      button(
        "Try " + data.labels[suggest] + " → at most " + worst + " left",
        () => fields[suggest].select.focus(),
        "text",
      ),
    );
  } else if (minimum === null)
    hint.textContent = "No row meets the locked choices. Unlock or change one to continue.";
  else if (minimum)
    hint.textContent =
      "Remove " +
      minimum +
      (minimum === 1 ? " condition" : " conditions") +
      " · " +
      alternatives.length +
      (alternatives.length === 1 ? " way" : " ways") +
      " to recover";
  const list = matches.length ? matches : alternatives;
  let index = 0;
  function show() {
    const next = list.slice(index, index + 12);
    for (const item of next) cards.append(matches.length ? card(item) : detour(item));
    index += next.length;
    more.replaceChildren();
    if (index < list.length)
      more.append(
        button("Show more (" + (list.length - index) + " left)", () => {
          const first = index;
          show();
          cards.children[first].tabIndex = -1;
          cards.children[first].focus();
        }),
      );
  }
  show();
}
query.oninput = () => {
  if (!query.value.trim()) locks.delete(-1);
  paint();
};
by("conflict").onclick = () => {
  clearAll();
  gap.fields.forEach((k, i) => (choices[data.labels.indexOf(k)] = gap.witness[i]));
  paint();
  by("total").focus();
};
by("reset").onclick = () => {
  clearAll();
  paint();
  query.focus();
};
by("custom").onclick = () => {
  const open = by("builder").hidden;
  by("builder").hidden = !open;
  by("custom").setAttribute("aria-expanded", String(open));
  by("custom").textContent = open ? "Close builder ×" : "Build your own ↗";
};
const notify = (msg) => (by("notice").textContent = msg);
by("restore").onclick = () => {
  readId++;
  by("download").disabled = false;
  load(original.csv, original.title);
  notify("Restored the original list.");
};
by("heading").oninput = (e) =>
  (document.title = by("title").textContent = e.target.value.trim() || "Untitled");
by("local").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const id = ++readId;
  e.target.value = "";
  by("download").disabled = true;
  try {
    if (file.size > MAX_BYTES) throw Error("Use a CSV up to 2 MiB.");
    const buf = await file.arrayBuffer();
    if (id !== readId) return;
    load(
      new TextDecoder("utf-8", { fatal: true }).decode(buf),
      file.name.replace(/\.csv$/i, "").slice(0, 100) || "New finder",
    );
    notify("Loaded " + data.items.length + " rows and " + data.labels.length + " filters.");
  } catch (err) {
    if (id === readId) notify(err.message + " The current list is unchanged.");
  } finally {
    if (id === readId) by("download").disabled = false;
  }
};
function save(name, type, text) {
  const a = node("a");
  a.download = name;
  const url = URL.createObjectURL(new Blob([text], { type }));
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
by("download").onclick = () => {
  try {
    save(
      "finder.html",
      "text/html;charset=utf-8",
      render(csv, by("heading").value, by("logic").textContent, by("style").textContent),
    );
    notify("Exported the full list. Filters will start empty.");
  } catch (e) {
    notify(e.message);
  }
};
by("sample").onclick = () =>
  save(
    "example.csv",
    "text/csv;charset=utf-8",
    "name,summary,url,Room,Equipment,Seats\nCedar,Bright workshop space near the entrance.,,Indoor,Projector|Board,12\nIris,Quiet room with a long table.,,Indoor,Board,6\nTerrace,Shaded terrace open in summer.,,Outdoor,Board,12\nStudio,Acoustic panels and a large screen.,,Indoor,Projector|Microphone,6\n",
  );
load(original.csv, original.title);
