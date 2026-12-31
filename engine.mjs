export const MAX_BYTES = 2 * 1024 * 1024;
const clean = (s) => s.normalize("NFKC").toLowerCase().trim();
function parseCSV(source) {
  if (typeof source !== "string" || new TextEncoder().encode(source).length > MAX_BYTES)
    throw Error("Use a UTF-8 CSV up to 2 MiB.");
  const text = source.replace(/^\uFEFF/, "");
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(text))
    throw Error("Unexpected control character in CSV.");
  const rows = [];
  let row = [],
    field = "",
    quoted = false,
    closed = false;
  const endField = () => {
    if (row.length >= 21) throw Error("Use at most 21 columns.");
    row.push(field.trim());
    field = "";
    closed = false;
  };
  const endRow = () => {
    endField();
    if (row.length > 1 || row[0] !== "") rows.push(row);
    row = [];
    if (rows.length > 5001) throw Error("Use at most 5,000 items.");
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === ",") endField();
    else if (ch === "\r" || ch === "\n") {
      endRow();
      if (ch === "\r" && text[i + 1] === "\n") i++;
    } else if (closed)
      throw Error("Unexpected text after closing quote at row " + (rows.length + 1));
    else if (ch === '"') {
      if (field) throw Error("Unexpected quote at row " + (rows.length + 1));
      quoted = true;
    } else field += ch;
  }
  if (quoted) throw Error("Unclosed quoted field.");
  if (field || closed || row.length) endRow();
  return rows;
}

function link(value, row) {
  if (!value) return "";
  try {
    const u = new URL(value);
    if (
      !["http:", "https:"].includes(u.protocol) ||
      u.username ||
      u.password ||
      !/^https?:\/\//i.test(value) ||
      /[\s\\]/.test(value)
    )
      throw Error();
    return u.href;
  } catch {
    throw Error("Expected an absolute HTTP(S) link without credentials at row " + row);
  }
}

export function catalog(text) {
  const [columns, ...records] = parseCSV(text);
  const meta = ["name", "summary", "url", "demo", "keywords"];
  if (!columns || !records.length || !["name", "summary", "url"].every((k) => columns.includes(k)))
    throw Error("Include name, summary, url and at least one item.");
  if (
    columns.some((c) => !c || c.length > 64) ||
    new Set(columns.map(clean)).size !== columns.length
  )
    throw Error("Use unique nonempty headings up to 64 characters.");
  const labels = columns.filter((c) => !meta.includes(c));
  if (!labels.length || labels.length > 16) throw Error("Use 1 to 16 filter columns.");
  const options = labels.map(() => new Set());
  const names = new Set();
  const items = records.map((fields, i) => {
    const row = i + 2;
    if (fields.length !== columns.length) throw Error("Wrong number of cells at row " + row);
    const get = (c) => fields[columns.indexOf(c)] ?? "";
    const name = get("name"),
      summary = get("summary");
    if (!name || !summary || name.length > 120 || summary.length > 600)
      throw Error("Check name (1–120) and summary (1–600) at row " + row);
    if (names.has(clean(name))) throw Error("Duplicate name at row " + row);
    names.add(clean(name));
    const values = labels.map((key, idx) => {
      const parts = [
        ...new Set(
          get(key)
            .split("|")
            .map((v) => v.trim()),
        ),
      ];
      if (parts.length > 20 || parts.some((v) => !v || v.length > 80))
        throw Error(
          "Check " + key + " at row " + row + ". Use 1–20 nonempty values up to 80 characters.",
        );
      for (const v of parts) options[idx].add(v);
      if (options[idx].size > 150)
        throw Error("Over 150 choices for " + key + ". Use keywords for free text.");
      return parts;
    });
    const search = clean([name, summary, get("keywords"), ...values.flat()].join(" "));
    return {
      name,
      summary,
      url: link(get("url"), row),
      demo: link(get("demo"), row),
      values,
      search,
    };
  });
  return { items, labels, options: options.map((o) => [...o].sort()) };
}

// Each row defines its own set of failed tests. For an exact minimum,
// count the smallest sets among rows passing every locked requirement.
export function solve(data, choices = [], query = "", locked = new Set()) {
  const { items, labels } = data;
  const active = [];
  for (let i = 0; i < labels.length; i++) if (choices[i]) active.push(i);
  const words = clean(query).split(/\s+/).filter(Boolean);
  if (words.length) active.push(-1);
  const matches = [],
    plans = new Map(),
    counts = labels.map(() => new Map());
  let best = Infinity;
  for (const item of items) {
    const miss = active.filter((idx) =>
      idx === -1
        ? !words.every((t) => item.search.includes(t))
        : !item.values[idx].includes(choices[idx]),
    );
    if (!miss.length) matches.push(item);
    // Counts reflect all other filters. Replacing one choice need not clear it first.
    if (miss.length <= 1) {
      for (let i = 0; i < labels.length; i++) {
        if (miss.length && miss[0] !== i) continue;
        for (const key of item.values[i]) counts[i].set(key, (counts[i].get(key) || 0) + 1);
      }
    }
    if (miss.some((k) => locked.has(k)) || miss.length > best) continue;
    if (miss.length < best) {
      best = miss.length;
      plans.clear();
    }
    if (!miss.length) continue;
    const id = miss.join(",");
    if (!plans.has(id)) plans.set(id, { drop: miss, count: 0, example: item.name });
    plans.get(id).count++;
  }
  const alternatives = [...plans.values()].sort((a, b) => b.count - a.count);
  let suggest = null,
    worst = matches.length;
  for (const [i, m] of counts.entries()) {
    if (choices[i] || !m.size) continue;
    const top = Math.max(...m.values());
    if (top < worst) {
      suggest = i;
      worst = top;
    }
  }
  return {
    matches,
    alternatives,
    suggest,
    worst,
    counts,
    minimum: best === Infinity ? null : best,
    active,
  };
}

export function diagnostics(data) {
  // Enumerate incompatible value pairs and their first concrete example per facet pair.
  const pairs = [];
  for (let i = 0; i < data.labels.length; i++) {
    for (let j = i + 1; j < data.labels.length; j++) {
      const present = new Map();
      for (const item of data.items) {
        for (const a of item.values[i]) {
          if (!present.has(a)) present.set(a, new Set());
          for (const b of item.values[j]) present.get(a).add(b);
        }
      }
      let missing = 0,
        witness = null;
      for (const a of data.options[i])
        for (const b of data.options[j]) {
          if (!present.get(a).has(b)) {
            missing++;
            witness ??= [a, b];
          }
        }
      if (missing) pairs.push({ fields: [data.labels[i], data.labels[j]], missing, witness });
    }
  }
  return { items: data.items.length, facets: data.labels.length, pairs };
}
