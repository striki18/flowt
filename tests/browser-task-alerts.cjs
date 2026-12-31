const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({
      permissions: ["notifications"],
      viewport: { width: 360, height: 800 },
    });
    p.setDefaultTimeout(12000);
    await p.addInitScript(() => {
      Object.defineProperty(Notification, "permission", { value: "granted" });
      window.alerts = [];
      navigator.serviceWorker.getRegistration = async () => ({
        showNotification: async (title, options) => alerts.push([title, options.body]),
      });
    });
    await p.clock.install({ time: new Date(2030, 1, 1, 8, 40) });
    await p.goto(process.env.FLOWT_ORIGIN + "/studio/notes");
    const click = (name) => p.getByRole("button", { name, exact: true }).click();
    for (const text of ["Buy groceries", "Call Maya today at 5 pm"]) {
      await p.getByLabel("Capture a memory").fill(text);
      await click("Send");
      await p.getByRole("button", { name: text, exact: true }).waitFor();
    }
    await click("Confirm");
    await p.getByLabel("Scheduled reminder").waitFor();
    for (const [h, m] of [
      [9, 0],
      [16, 30],
      [16, 50],
      [17, 0],
    ]) {
      await p.clock.setFixedTime(new Date(2030, 1, 1, h, m, 12));
      await p.evaluate(() => window.dispatchEvent(new Event("focus")));
      await p.waitForTimeout(250);
      await p.evaluate(() => window.dispatchEvent(new Event("focus")));
    }
    await p.waitForTimeout(400);
    const items = await p.evaluate(() => window.alerts);
    console.log(items);
    assert.deepEqual(
      items.map((pair) => pair[0]),
      ["1 unfinished task", "Due in 30 minutes", "Due in 10 minutes", "Due now"],
    );
    assert.equal(items[0][1], "Buy groceries");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
