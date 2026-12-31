import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalog, solve, MAX_BYTES, diagnostics } from "./engine.mjs";
import { run, build } from "./cli.mjs";
const csv = readFileSync("example.csv", "utf8");
const rooms = catalog(csv);
const header = "name,summary,url,Color\n";
test("UTF-8 BOM, quoted separators, embedded CRLF and doubled quotes", () => {
  const { items } = catalog(
    "\ufeff" + header + '"a,b","""new""\r\nline",https://example.org,Red|Blue|Red\r\n\r\n',
  );
  assert.deepEqual(items[0], {
    name: "a,b",
    summary: '"new"\r\nline',
    url: "https://example.org/",
    demo: "",
    values: [["Red", "Blue"]],
    search: 'a,b "new"\r\nline  red blue',
  });
});
test("broken quotes and ragged input report the problem", () => {
  for (const row of ['A,a"b,,R', 'A,"x"y,,R', 'A,"x,,R', "A,b,", "A,b,,r,extra"])
    assert.throws(() => catalog(header + row), /row 2|Unclosed/);
});
test("normalized duplicate headers and names are rejected", () => {
  assert.throws(() => catalog("name,summary,url,Name\na,b,,1"), /unique/);
  assert.throws(() => catalog(header + "Ｔｅｓｔ,b,,R\ntest,c,,B"), /Duplicate/);
});
test("missing required columns, values or filters are rejected", () => {
  for (const text of [
    header,
    header + "a,b,,x|",
    header + ",b,,x",
    header + "a,,,x",
    "name,summary,url\na,b,",
    "name,summary,Color\na,b,R",
  ])
    assert.throws(() => catalog(text));
});
test("both link fields require HTTP(S) without credentials", () => {
  for (const url of [
    "javascript:alert(1)",
    "//example.org",
    "ftp://example.org",
    "https://a:b@x",
    "https://x/y z",
    "data:text/plain,Hi",
    "http:\\x",
  ]) {
    for (const links of [
      [url, ""],
      ["", url],
    ])
      assert.throws(() => catalog("name,summary,url,demo,Test\na,b," + links.join(",") + ",ok"));
  }
});
test("bytes, row count, option count and tag width are bounded", () => {
  assert.throws(() => catalog("ø".repeat(MAX_BYTES / 2 + 1)), /2 MiB/);
  assert.throws(() => catalog(header + "a,b,,r\n".repeat(5001)), /5,000/);
  assert.throws(
    () => catalog(header + Array.from({ length: 151 }, (_, i) => i + ",b,," + i).join("\n")),
    /150/,
  );
  assert.throws(() => catalog(header + "a,b,," + "R".repeat(81)), /80/);
});
test("multi-term search normalizes case and includes keywords and facets", () => {
  const data = catalog("name,summary,url,keywords,Shape\nOne,demo,,مثلث,Triangular");
  assert.equal(solve(data, [], "tRI  مثلث").matches.length, 1);
  assert.equal(solve(data, [], "tri square").matches.length, 0);
});
test("multiple tags in a cell produce distinct counts", () => {
  const answer = solve(rooms, ["Indoor", "Projector"]);
  assert.deepEqual(
    answer.matches.map((i) => i.name),
    ["Cedar", "Studio"],
  );
  assert.deepEqual(Object.fromEntries(answer.counts[1]), { Projector: 2, Board: 2, Microphone: 1 });
  assert.equal(answer.counts[0].get("Indoor"), 2);
});
test("all cheapest repairs are sorted by recovered rows", () => {
  const answer = solve(rooms, ["Outdoor", "Projector"]);
  assert.equal(answer.minimum, 1);
  assert.deepEqual(answer.alternatives, [
    { drop: [0], count: 2, example: "Cedar" },
    { drop: [1], count: 1, example: "Terrace" },
  ]);
});
test("locks stay in force including when both incompatible choices are locked", () => {
  const q = ["Outdoor", "Projector"];
  assert.deepEqual(
    solve(rooms, q, "", new Set([0])).alternatives.map((a) => a.drop),
    [[1]],
  );
  const none = solve(rooms, q, "", new Set([0, 1]));
  assert.equal(none.minimum, null);
  assert.deepEqual(none.alternatives, []);
});
test("treat the search as one requirement and allow it to be locked", () => {
  const opts = ["Indoor", "Projector"];
  const result = solve(rooms, opts, "open summer", new Set([-1]));
  assert.equal(result.minimum, 2);
  assert.deepEqual(result.alternatives[0], { drop: [0, 1], count: 1, example: "Terrace" });
  assert.deepEqual(solve(rooms, opts, "open summer").alternatives[0].drop, [-1]);
});
test("next question minimizes the largest remaining group", () => {
  const s = solve(rooms);
  assert.equal(s.suggest, 2);
  assert.equal(s.worst, 2);
  assert.equal(solve(rooms, ["Outdoor"]).suggest, null);
  assert.equal(solve(rooms, ["Outdoor"]).minimum, 0);
});
test("audit reports concrete uncovered pairs only", () => {
  assert.deepEqual(diagnostics(rooms), {
    items: 4,
    facets: 3,
    pairs: [
      { fields: ["Room", "Equipment"], missing: 2, witness: ["Outdoor", "Microphone"] },
      { fields: ["Room", "Seats"], missing: 1, witness: ["Outdoor", "6"] },
      { fields: ["Equipment", "Seats"], missing: 1, witness: ["Microphone", "12"] },
    ],
  });
  assert.deepEqual(diagnostics(catalog(header + "a,b,,x")).pairs, []);
});
test("exhaustive subset enumeration agrees with 400 seeded multivalue cases", () => {
  let seed = 0x169307;
  const rand = (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed * n) / 2 ** 32);
  };
  for (let round = 0; round < 400; round++) {
    const dims = Array.from({ length: 1 + rand(6) }, (_, i) => i);
    const rows = Array.from({ length: 1 + rand(12) }, (_, i) => [
      i,
      rand(2) ? "east" : "west",
      "",
      ...dims.map(() => ["x", "y", "z", "x|y", "y|z"][rand(5)]),
    ]);
    const data = catalog(
      ["name,summary,url," + dims.join(","), ...rows.map((r) => r.join(","))].join("\n"),
    );
    const choices = dims.map(() => ["x", "y", "z", ""][rand(4)]);
    const query = rand(2) ? "east" : "";
    const active = dims.filter((i) => choices[i]);
    if (query) active.push(-1);
    const locks = new Set(active.filter(() => !rand(3)));
    const actual = solve(data, choices, query, locks);
    const possible = [];
    for (let mask = 0; mask < 2 ** active.length; mask++) {
      const drop = active.filter((_, i) => mask & (1 << i));
      if (drop.some((i) => locks.has(i))) continue;
      const fit = rows.filter((r) =>
        active.every(
          (i) =>
            drop.includes(i) ||
            (i === -1 ? r[1] === query : r[i + 3].split("|").includes(choices[i])),
        ),
      );
      if (fit.length) possible.push({ drop, count: fit.length, example: String(fit[0][0]) });
      if (!mask) assert.equal(actual.matches.length, fit.length);
    }
    const minimum = possible.length ? Math.min(...possible.map((p) => p.drop.length)) : null;
    assert.equal(actual.minimum, minimum);
    const ordered = (list) => list.map((v) => JSON.stringify(v)).sort();
    assert.deepEqual(
      ordered(actual.alternatives),
      ordered(possible.filter((p) => p.drop.length === minimum && minimum)),
    );
  }
});
test("HTML escapes titles, text and script terminators, retaining link fallback", () => {
  const payload = "</title><script>alert(1)</script>";
  const html = build(header + payload + ",b,https://example.org?a=b&x=z,R", payload);
  assert.equal(html.includes(payload), false);
  assert.match(html, /href="https:\/\/example.org\/\?a=b&amp;x=z"/);
  assert.match(html, /\\u003c\/script>/);
  assert.equal(html.match(/<\/script>/g).length, 2);
  assert.throws(() => build(csv, " "), /title/);
});
test("CLI writes once, refuses non-HTML targets, rejects invalid UTF-8", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "facet-detour-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const output = join(folder, "guide.html");
  const args = ["build", "example.csv", output, "Choose a room"];
  run(args);
  assert.equal(readFileSync(output, "utf8"), build(csv, "Choose a room"));
  assert.throws(() => run(args), /EEXIST/);
  assert.throws(() => run(["build", "example.csv", "example.csv"]), /html/);
  const bad = join(folder, "bad.csv");
  writeFileSync(bad, Buffer.from([255]));
  assert.throws(() => run(["audit", bad]), /encoded data|valid/i);
});
test("process exit codes and parseable audit JSON", () => {
  const cli = (...args) => spawnSync(process.execPath, ["cli.mjs", ...args], { encoding: "utf8" });
  const audit = cli("audit", "example.csv");
  assert.equal(audit.status, 0);
  assert.deepEqual(JSON.parse(audit.stdout), diagnostics(rooms));
  const bad = cli("example.csv");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Usage/);
});
test("the published example is current and all demo links use HTTPS", () => {
  const text = readFileSync("tools.csv", "utf8");
  assert.equal(build(text, "Find a developer tool"), readFileSync("index.html", "utf8"));
  const { items } = catalog(text);
  assert.ok(
    items.every(
      (i) => i.url.startsWith("https://github.com/") && (!i.demo || i.demo.startsWith("https://")),
    ),
  );
});
test("NUL inside the catalog cannot change the HTML representation", () => {
  assert.throws(() => catalog(header + "A,B,,Va\u0000lue"), /control character/);
});
