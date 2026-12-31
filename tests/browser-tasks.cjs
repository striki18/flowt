const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(6000);
  const click = (name) => p.getByRole("button", { name, exact: true }).tap();
  const send = async (text) => {
    await p.getByLabel("Capture a memory").fill(text);
    await click("Send");
    await p.getByRole("button", { name: text, exact: true }).waitFor();
  };
  try {
    await p.goto(process.env.FLOWT_ORIGIN + "/studio/notes");
    await send("The garden looks good.");
    await send("Buy groceries");
    await send("Call Maya tomorrow at 5 pm");
    await click("Confirm");
    await p.getByLabel("Scheduled reminder").waitFor();
    if (process.env.FLOWT_CAPTURE) await p.screenshot({ path: "../../outputs/task-screen.png" });
    await click("Tasks");
    const check = p.getByRole("checkbox", { name: /groceries/i });
    assert.equal(await p.locator(".library-message").count(), 1);
    await check.tap();
    await p.locator("[data-task=done]").waitFor();
    await p.reload();
    await p.locator("[data-task=done]").waitFor();
    await check.tap();
    await p.locator("[data-task=open]").waitFor();
    await click("Notes");
    assert.equal(await p.locator(".library-message").count(), 1);
    await click("The garden looks good.");
    await click("Make task");
    await p.getByText("Remove task", { exact: true }).waitFor();
    await click("← Back");
    await click("Tasks");
    assert.equal(await p.locator("[data-task=open]").count(), 2);
    await click("Buy groceries");
    await click("Remove task");
    await p.getByText("Make task", { exact: true }).waitFor();
    await click("← Back");
    await click("Reminders");
    assert.equal(await p.locator(".library-message").count(), 1);
    await click("All");
    assert.equal(await p.locator(".library-message").count(), 3);
    console.log(
      "Task recognition, completion, reload, reopen, manual correction, filters and reminder isolation passed",
    );
  } catch (e) {
    console.log((await p.locator("body").innerText()).slice(-420));
    throw e;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
