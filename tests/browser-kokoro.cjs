const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const origin = process.env.FLOWT_ORIGIN || "http://localhost:5479";
  const browser = await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(18000);
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  p.on("pageerror", (e) => console.log(e.message));
  const tap = (name) => p.getByRole("button", { name, exact: true }).tap();
  try {
    await p.goto(origin + "/studio/settings");
    await p.getByText("Voices", { exact: true }).first().tap();
    await p.evaluate(() => {
      window.samples = 0;
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        this.onplaying = () => window.samples++;
        return play.call(this);
      };
    });
    const names = ["Heart", "Bella", "Emma", "Michael", "George", "Daniel"];
    for (const [i, name] of names.entries()) {
      await tap("Preview " + name);
      await p.waitForFunction((i) => window.samples > i, i);
    }
    console.log("All previews started");
    for (const name of names) {
      const row = p.locator(".voice-row").filter({ hasText: name });
      await row.getByText("Download").tap();
      await row.getByText(/Selected|^Use$/).waitFor({ timeout: 180000 });
      console.log("Saved", name);
    }
    await p.locator(".voice-row").filter({ hasText: "George" }).getByText("Use").tap();
    await p.getByText("✓ Selected").waitFor();
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await p.goto(origin + "/studio/read");
    await tap("Paste text");
    await p.getByLabel("Reading text").fill("The wind was still. We waited for the boat.");
    await tap("Add to bookshelf");
    await tap("Listen");
    await tap("Full screen");
    const voice = p.getByLabel("Voice", { exact: true });
    await p.waitForFunction(
      () => document.querySelector("[aria-label=Voice]")?.value === "bm_george",
    );
    await ctx.setOffline(true);
    await p.reload();
    await tap("Listen");
    await tap("Full screen");
    await p.evaluate(() => {
      window.clips = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        const buf = this.buffer.getChannelData(0);
        clips.push([
          this.buffer.duration,
          buf.some((x) => Math.abs(x) > 0.01),
          Math.round(performance.now()),
          args[0],
        ]);
        return start.apply(this, args);
      };
    });
    const ids = ["af_heart", "af_bella", "bf_emma", "am_michael", "bm_george", "bm_daniel"];
    for (const id of ids) {
      await voice.selectOption(id);
      const n = await p.evaluate(() => clips.length);
      await p.locator("article").getByText("The", { exact: true }).first().tap();
      await p.waitForFunction(
        (n) => clips.length >= n + 2 || document.querySelector("[data-reader] [role=alert]"),
        n,
        { timeout: 90000 },
      );
      const clips = await p.evaluate((n) => window.clips.slice(n), n);
      console.log(id, clips);
      assert(clips.length >= 2 && clips.every(([d, a]) => d > 0.1 && a));
      assert(Math.abs(clips[1][3] - clips[0][3] - clips[0][0]) < 0.002);
      if (id === "af_heart") {
        await tap("Pause");
        await tap("Resume");
        await p.waitForFunction(() => clips.length > 2, null, { timeout: 90000 });
      }
      await tap("Stop player");
    }
    console.log("Offline synthesis passed");
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(-460));
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
