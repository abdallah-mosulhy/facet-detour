# Facet Detour · Offline faceted search for CSV directories

Turn a CSV into a searchable directory you can send as **one offline HTML file**. When filters produce zero results, readers see every shortest way back, how many results each change restores and an example. Lock the requirements that matter.

[Try the developer tool finder](https://abdallah-mosulhy.github.io/facet-detour/) · [Download offline HTML](https://github.com/abdallah-mosulhy/facet-detour/releases/download/v1.0.0/facet-detour.html) · [Node package](https://github.com/abdallah-mosulhy/facet-detour/releases/download/v1.0.0/facet-detour-1.0.0.tgz) · [العربية](README.ar.md) · [More examples](https://abdallah-mosulhy.github.io/kitfold-html/examples.html)

[![AI + Colors → Relax one filter → Recover results](walkthrough.gif)](https://abdallah-mosulhy.github.io/facet-detour/)

<details>
<summary>View the original still image</summary>

[![AI and Colors have no common matches. Removing Colors recovers six results. Removing AI recovers one.](preview.png)](https://abdallah-mosulhy.github.io/facet-detour/)

</details>

## Take a 30-second tour

1. Click **Try a conflict** in the live finder. It combines two values that never occur together in the [30-tool example](tools.csv).
2. Lock **Area**. Only the suggestion that preserves your area remains. Click **Apply change**.
3. Click **Reset all** and try `sticky`, `RAG`, `جدولة` or `تباين`. The next filter hint chooses the question with the smallest worst-case result count.
4. Open **Build your own**. Download the room example, open it as CSV, change the page title and **Save finder**. Open the new file offline. It includes the builder so its next owner can replace the data too.

No server, network requests, tracking or runtime dependencies for local use. Links you choose to follow lead to external sites. A static list of names, descriptions and primary links also works without JavaScript.

## Bring your own data

Use a service catalog, compatibility matrix, library shortlist or resource directory. See [example.csv](example.csv).

```csv
name,summary,url,Room,Equipment,Seats
Cedar,Bright workshop space near the entrance.,,Indoor,Projector|Board,12
Iris,Quiet room with a long table.,,Indoor,Board,6
Terrace,Shaded terrace open in summer.,,Outdoor,Board,12
Studio,Acoustic panels and a large screen.,,Indoor,Projector|Microphone,6
```

With **Outdoor** and **Projector** selected, removing Room gives two matches. Removing Equipment gives one. Locking both makes recovery impossible until you change one of them.

| Column | How to use it |
| --- | --- |
| `name` | Required, unique after case and NFKC normalization, up to 120 characters |
| `summary` | Required description, up to 600 characters |
| `url` | Required column, blank cells allowed |
| `demo` | Optional second link |
| `keywords` | Optional search synonyms, including other languages |
| Any other heading | A filter. Give each row one or more values separated by `\|`. The first filter appears as tags. |

Use the exact lowercase metadata headings. Link values must be absolute HTTP(S) URLs without embedded credentials. Headings are unique, up to 64 characters. Filter values are case-sensitive, up to 80 characters, 20 per cell and 150 distinct options per column. Use 1–16 filter columns, up to 5,000 rows and 2 MiB. Use comma-separated UTF-8, quote cells containing commas or line breaks and double internal quotes. Surrounding whitespace is trimmed.

**Sharing** exports the entire supplied CSV including keywords. The current filters, locks, search text and prior dataset are excluded. Check every link, remove sensitive data first and open HTML from trusted sources only.

## Use a terminal or CI

With Node.js 20+ in this repository, run

```sh
node cli.mjs audit example.csv
node cli.mjs build example.csv rooms.html "Choose a room"
```

Or install the [release archive](https://github.com/abdallah-mosulhy/facet-detour/releases/tag/v1.0.0) locally.

```sh
npm install --offline --ignore-scripts ./facet-detour-1.0.0.tgz
npx --offline facet-detour audit your-catalog.csv
npx --offline facet-detour build your-catalog.csv directory.html
```

The build refuses to overwrite files. Audit emits JSON with item and facet totals plus each pair of fields with missing combinations, the number missing and one witness. A missing pair may be intentional. Audit succeeds on valid data, including gaps. Invalid input exits with code 1. Three or more choices can still conflict when all pairs are covered.

## Use the solver separately

```js
import { readFileSync } from "node:fs"
import { catalog, solve } from "facet-detour"

const data = catalog(readFileSync("example.csv", "utf8"))
const result = solve(data, ["Outdoor", "Projector"], "", new Set([0]))
console.log(result.alternatives)
// [{ drop: [1], count: 1, example: "Terrace" }]
```

Choices follow `data.labels` in column order. Leave a choice empty to skip it. Search matches all whitespace-separated terms as normalized substrings across name, summary, keywords and filter values. It counts as one requirement with index `-1`. Locks protect active requirements during recovery. Option counts reflect replacing that field while retaining every other condition. Multi-value groups may overlap.

**Why the answers are exact.** Each row has a set of failed requirements. Discard rows that fail a lock. A row can only return if every condition in its failed set is removed. The smallest remaining set size therefore gives the minimum number of removals. For a plan of that size, any row it recovers has exactly that failed set. Grouping equal sets counts the matches in one pass without exploring all subsets. This optimizes the number of conditions removed, with equal weight per condition. A minimum of zero means a match exists. A null minimum means no allowed removal can help.

## Develop

```sh
node bundle.mjs
node --test engine.test.mjs
# Optional end-to-end tests
npm install --no-save --package-lock=false playwright
npx playwright install chromium firefox webkit
node browser.cjs
```

The tests compare the solver with exhaustive subset enumeration over 400 seeded cases. Browser checks cover local imports, exports, fallback content, locked conflicts and mobile widths. Set `CHROME_CHANNEL=chrome` to test installed Chrome instead of bundled Chromium. Regenerate `index.html` after changes to the example or application. Publish that single file on any static host that permits inline scripts and styles.

[MIT](LICENSE)

## Related tools

- [Kitfold](https://github.com/abdallah-mosulhy/kitfold-html) — Collect standalone apps in one file and use them offline.
- [CSV Witness](https://github.com/abdallah-mosulhy/duckdb-csv-witness) — See which records DuckDB skipped and which values changed.
