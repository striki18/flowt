import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(name, deps = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync("src/studio/" + name + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("exports", "require", "localStorage", code)(exports, (key) => deps[key], {
    getItem: () => null,
  });
  return exports;
}
const plan = load("task-plan");
const timed = {
  id: "123",
  body: "Phone John",
  task: "open",
  remindAt: +new Date(2035, 4, 5, 17, 0),
};
const untimed = { id: "456", body: "Groceries", task: "open" };
test("Tasks alert at 16:30, 16:50, 17:00 and include only unfinished untimed items in one digest", () => {
  const tasks = plan.taskPlan(
    [timed, untimed, { id: "note", body: "Thought" }, { ...untimed, task: "done", body: "Done" }],
    "09:00",
  );
  assert.equal(tasks.length, 4);
  for (const [i, [h, m]] of [
    [16, 30],
    [16, 50],
    [17, 0],
    [9, 0],
  ].entries()) {
    const at = +new Date(2035, 4, 5, h, m);
    assert.deepEqual(plan.browserDue(tasks, at + 15000), [tasks[i]]);
    assert.deepEqual(plan.browserDue(tasks, at + 60000), []);
  }
  assert.equal(tasks[3].body, "Groceries");
  assert.equal(plan.browserDue(tasks, +new Date(2035, 4, 6, 9, 0)).length, 1);
});
test("Android scheduler skips past times, avoids duplicates and cancels alerts on completion or rescheduling", async () => {
  let pending = [{ id: 1 }];
  let exact = "denied";
  const alarms = {
    checkPermissions: async () => ({ display: "granted" }),
    checkExactNotificationSetting: async () => ({ exact_alarm: exact }),
    createChannel: async () => {},
    getPending: async () => ({ notifications: pending }),
    schedule: async ({ notifications }) => pending.push(...notifications),
    cancel: async ({ notifications }) => {
      pending = pending.filter((n) => !notifications.some((x) => x.id === n.id));
    },
  };
  const { syncNotes } = load("phone-reminders", {
    "./task-plan": plan,
    "@capacitor/core": { Capacitor: { getPlatform: () => "android" }, registerPlugin: () => ({}) },
    "@capacitor/local-notifications": { LocalNotifications: alarms },
    "./account-session": { scope: "" },
  });
  await syncNotes([timed, untimed]);
  assert.equal(pending.length, 5);
  assert(pending.slice(1).every((alarm) => alarm.smallIcon === "ic_flowt_notification"));
  assert.deepEqual(pending.at(-1).schedule.on, { hour: 9, minute: 0 });
  const before = pending.slice();
  await syncNotes([timed, untimed]);
  assert.deepEqual(pending, before);
  exact = "granted";
  await syncNotes([timed, untimed]);
  assert.equal(pending.length, before.length);
  assert(pending.slice(1).every((alarm) => alarm.extra.exact && !before.some((old) => old.id === alarm.id)));
  await syncNotes([{ ...timed, remindAt: Date.now() + 15 * 60000 }]);
  assert.equal(pending.length, 3);
  assert.deepEqual(
    pending.slice(1).map((a) => a.title),
    ["Due in 10 minutes", "Due now"],
  );
  const late={...timed,remindAt:Date.now()-1000}
  const old=plan.taskPlan([late],"09:00")[2]
  pending.push({id:99,title:old.title,body:old.body,extra:{key:old.key,scope:"",exact:true}})
  await syncNotes([late])
  assert.deepEqual(pending.map(item=>item.id),[1,99])
  await syncNotes([{ ...timed, task: "done" }]);
  assert.deepEqual(pending, [{ id: 1 }]);
});

test("Android waits for the notification permission prompt before synchronising new tasks", async () => {
  let grant;
  const result = new Promise((resolve) => {
    grant = resolve;
  });
  const added = [];
  const alarms = {
    checkPermissions: async () => ({ display: "prompt" }),
    checkExactNotificationSetting: async () => ({ exact_alarm: "granted" }),
    requestPermissions: () => result,
    createChannel: async () => {},
    getPending: async () => ({ notifications: [] }),
    schedule: async ({ notifications }) => added.push(...notifications),
  };
  const phone = load("phone-reminders", {
    "./task-plan": plan,
    "@capacitor/core": { Capacitor: { getPlatform: () => "android" }, registerPlugin: () => ({}) },
    "@capacitor/local-notifications": { LocalNotifications: alarms },
    "./account-session": { scope: "" },
  });
  const prompt = phone.askForTasks();
  const sync = phone.syncNotes([timed]);
  await new Promise((r) => setTimeout(r, 5));
  grant({ display: "granted" });
  await Promise.all([prompt, sync]);
  assert.equal(added.length, 3);
});

test("Snooze schedules only one alert at the new time", () => {
  const alarms=plan.taskPlan([{...timed,snoozed:true}], "09:00");
  assert.deepEqual(alarms.map(alarm=>alarm.at),[timed.remindAt]);
  assert.equal(plan.taskPlan([{...timed,snoozed:true,task:"done"}],"09:00").length,0);
});
