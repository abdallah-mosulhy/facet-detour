const { chromium, firefox, webkit } = require("playwright");
const assert = require("node:assert/strict");
const { readFileSync, mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { pathToFileURL } = require("node:url");

async function check(engine) {
  const browser = await engine.launch(
    engine === chromium && process.env.CHROME_CHANNEL
      ? { channel: process.env.CHROME_CHANNEL }
      : {},
  );
  const dir = mkdtempSync(join(tmpdir(), "test-finder-"));
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(6000);
    const errors = [],
      network = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) network.push(r.url());
    });
    const $ = (sel) => page.locator(sel);
    const download = async (id) => {
      const [file] = await Promise.all([page.waitForEvent("download"), $(id).click()]);
      const filePath = join(dir, file.suggestedFilename());
      await file.saveAs(filePath);
      return filePath;
    };
    const ready = async (msg) => page.locator("#notice").filter({ hasText: msg }).waitFor();
    const entry = pathToFileURL(resolve("index.html")).href;
    await page.goto(entry);
    for (const width of [320, 375, 640, 641, 820, 1440]) {
      await page.setViewportSize({ width, height: 780 });
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll(".lock")].every(
              (el) => el.scrollWidth <= el.clientWidth + 1,
            ),
        ),
        String(width),
      );
    }
    assert.equal(await $("#cards article").count(), 12);
    await $("#more button").click();
    await $("#more button").click();
    assert.equal(await $("#cards article").count(), 30);
    assert.equal(await $("#cards a").count(), 36);
    console.log("PASS responsive controls, progressive rendering and links");
    await $("#q").fill("أوزان");
    assert.equal(await $("#cards h3").textContent(), "LoRA Fit Map");
    await $("#q").fill("a-query-never-in-the-data");
    await $(".search .lock").click();
    assert.match(await $("#hint").textContent(), /locked choices/);
    await $("#reset").click();
    await $("#hint button").click();
    assert.equal(await page.evaluate(() => document.activeElement.id), "choice1");
    console.log("PASS multilingual search, locked query and recommended filter");
    await $("#conflict").click();
    assert.equal(await $(".plan").count(), 2);
    await $("#filters .lock").first().click();
    assert.equal(await $(".plan").count(), 1);
    const pinned = await $("#choice0").inputValue();
    await $(".plan button").click();
    assert.equal(await $("#choice0").inputValue(), pinned);
    assert.notEqual(await $("#total").textContent(), "No exact matches");
    console.log("PASS make a conflict, pin one choice and apply the other plan");
    await $("#custom").click();
    const sample = await download("#sample");
    assert.equal(readFileSync(sample, "utf8").trim(), readFileSync("example.csv", "utf8").trim());
    await $("#local").setInputFiles(sample);
    await ready("Loaded 4");
    await $("#choice0").selectOption("Outdoor");
    assert.match(await $('#choice1 option[value="Projector"]').textContent(), /\(0\)/);
    await $("#choice1").selectOption("Projector");
    assert.equal(await $(".plan .badge").first().textContent(), "2 matches");
    await $("#local").setInputFiles({
      name: "bad.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("oops"),
    });
    await ready("unchanged");
    assert.equal(await $(".plan").count(), 2);
    await $("#restore").click();
    assert.equal(await $("#total").textContent(), "30 of 30 results");
    console.log("PASS sample, live counts, failed import preserves selection, restore");
    const tricky = "</script><b>content</b>";
    await $("#local").setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("name,summary,url,Kind\n" + tricky + ",safe,,A\nNext,test,,B"),
    });
    await ready("Loaded 2");
    await $("#heading").fill(tricky);
    await $("#choice0").selectOption("B");
    const saved = await download("#download");
    assert.ok(!readFileSync(saved, "utf8").includes("LoRA Fit Map"));
    await page.goto(pathToFileURL(saved).href);
    assert.equal(await page.title(), tricky);
    assert.equal(await $("#cards h3").first().textContent(), tricky);
    assert.equal(await $("#cards h3").count(), 2);
    assert.equal(await $("b").count(), 0);
    await $("#custom").click();
    assert.equal(await $("#choice0").inputValue(), "");
    const savedAgain = await download("#download");
    assert.deepEqual(readFileSync(saved), readFileSync(savedAgain));
    console.log("PASS standalone round trip with markup, empty filters, no previous dataset");
    const plain = await browser.newPage({ javaScriptEnabled: false });
    await plain.goto(entry);
    assert.equal(await plain.locator("#initial article a").count(), 30);
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
    console.log("PASS static fallback and local session with no HTTP requests or exceptions");
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
(async () => {
  for (const engine of [chromium, firefox, webkit]) {
    console.log("Checking", engine.name());
    await check(engine);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
