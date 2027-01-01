const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const p = await b.newPage({
    viewport: { width: 360, height: 800 },
    hasTouch: true,
    serviceWorkers: "block", permissions:["notifications"],
  });
  p.setDefaultTimeout(18000);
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
    const reminder=p.getByRole('group',{name:'Reminder suggestion'});
    await reminder.getByText(/30 min before, 10 min before/).waitFor();
    const card=reminder.locator('..');
    const widths=await card.evaluate(el=>[el.getBoundingClientRect().width,el.parentElement.getBoundingClientRect().width]);
    assert(Math.abs(widths[0]-widths[1])<1);
    await click("Confirm");
    await p.getByLabel("Scheduled reminder").waitFor();
    await click('Actions for Call Maya tomorrow at 5 pm');
    await click('Snooze 10 min');
    await p.getByText('Snoozed · one alert').waitFor();
    await click('Actions for Buy groceries');
    await click('Pin');
    await p.locator('.drop-pins summary').waitFor();
    await p.locator('.drop-pins summary').tap();
    await p.locator('.drop-pins').getByRole('button',{name:'Buy groceries'}).waitFor();
    await click('Actions for Buy groceries');
    await click('Unpin');
    await p.locator('.drop-pins').waitFor({state:'detached'});
    await p.getByRole('button',{name:'The garden looks good.',exact:true}).evaluate(button=>{
      const pointer={pointerType:'touch',pointerId:1,isPrimary:true,bubbles:true,buttons:1,clientY:50}
      button.dispatchEvent(new PointerEvent('pointerdown',{...pointer,clientX:145}))
      button.dispatchEvent(new PointerEvent('pointermove',{...pointer,clientX:65}))
    })
    await p.getByRole('dialog',{name:'Message actions'}).waitFor()
    await click('Convert to reminder');
    await p.getByRole('group',{name:'Reminder suggestion'}).waitFor();
    await click('Dismiss');
    if (process.env.FLOWT_CAPTURE) await p.screenshot({ path: "../../outputs/task-screen.png" });
    await click("Tasks");
    const check = p.getByRole("checkbox", { name: /groceries/i });
    assert.equal(await p.locator(".library-message").count(), 2);
    await check.tap();
    await p.locator("[data-task=done]").waitFor();
    await p.reload();
    await p.locator("[data-task=done]").waitFor();
    await check.tap();
    await p.getByRole("checkbox",{name:/Complete Buy groceries/i}).waitFor();
    await click("Notes");
    assert.equal(await p.locator(".library-message").count(), 1);
    await click("The garden looks good.");
    await click("Make task");
    await p.getByText("Remove task", { exact: true }).waitFor();
    await click("← Back");
    await click("Tasks");
    assert.equal(await p.locator("[data-task=open]").count(), 3);
    await click("Buy groceries");
    await click("Remove task");
    await p.getByText("Make task", { exact: true }).waitFor();
    await click("← Back");
    await click("Tasks");
    assert.equal(await p.locator(".library-message").count(), 2);
    await p.getByRole("checkbox",{name:/Complete Call Maya/i}).tap()
    await p.getByLabel('Scheduled reminder').waitFor({state:'detached'})
    await p.getByRole("checkbox",{name:/Reopen Call Maya/i}).waitFor()

    await click("All");
    assert.equal(await p.locator(".library-message").count(), 3);
    await send("drop book 2 weeks from now");
    await reminder.getByText(/30 min before, 10 min before/).waitFor();
    await click("Confirm");
    await p.getByLabel("Scheduled reminder").waitFor();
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
