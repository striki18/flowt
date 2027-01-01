import { browserDue, taskPlan } from "./task-plan";
import type { MemoryItem } from "./nexus-store";
import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  LocalNotifications as alarms,
  type LocalNotificationSchema,
} from "@capacitor/local-notifications";
import { App } from "@capacitor/app";
import { scope } from "./account-session";
import { loadNexus, openNexus } from "./nexus-store";

export const onPhone = Capacitor.getPlatform() === "android";
export const reminderSettings = registerPlugin<{
  powerSaving(): Promise<{ enabled: boolean }>;
  openBatterySaver(): Promise<void>;
}>("ReminderSettings");
const channel = "flowt-reminders";
const dailyId = 1;
export const taskPermissionMessage = "Tasks saved. Allow notifications in Settings.";
const notesKey = "flowt.phoneNotes" + scope;
const local = "flowt.profile";
export const notesEnabled = () =>
  onPhone
    ? localStorage.getItem(notesKey) !== "off"
    : typeof Notification !== "undefined" &&
      Notification.permission === "granted" &&
      localStorage.getItem("nexus.notify") !== "off";
export const taskTime = () => localStorage.getItem("flowt.taskTime" + scope) || "09:00";
export function changeTaskTime(time: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
  localStorage.setItem("flowt.taskTime" + scope, time);
  return syncNotes();
}
export async function toggleTasks(enabled: boolean) {
  if (onPhone) return setPhoneNotes(enabled);
  if (
    enabled &&
    (typeof Notification === "undefined" || (await Notification.requestPermission()) !== "granted")
  )
    throw Error("Allow notifications in browser settings.");
  localStorage.setItem("nexus.notify", enabled ? "on" : "off");
}
let requesting: Promise<boolean> | undefined;
export async function askForTasks() {
  if (onPhone) {
    if (notesEnabled()) {
      requesting ??= phonePermission(true).finally(() => {
        requesting = undefined;
      });
      await requesting;
    }
  } else if (
    typeof Notification !== "undefined" &&
    Notification.permission === "default" &&
    !localStorage.getItem("nexus.notify")
  ) {
    await Notification.requestPermission();
  }
}

const valid = () =>
  scope === (localStorage.getItem(local) ? "." + localStorage.getItem(local) : "");
let pending = Promise.resolve();
function serial(fn: () => Promise<void>) {
  const result = pending.then(fn);
  pending = result.catch(() => {});
  return result;
}

export async function phonePermission(ask = false) {
  const state = await alarms.checkPermissions();
  if (state.display === "granted") return true;
  return ask && (await alarms.requestPermissions()).display === "granted";
}
export async function exactAllowed() {
  return (await alarms.checkExactNotificationSetting()).exact_alarm === "granted";
}
export async function allowExact() {
  await alarms.changeExactNotificationSetting();
}
async function setup() {
  await alarms.createChannel({
    id: channel,
    name: "Reminders",
    importance: 4,
    visibility: 0,
    vibration: true,
  });
}
export async function setPhoneNotes(enabled: boolean) {
  if (enabled && !(await phonePermission(true)))
    throw Error("Allow notifications in Android settings for Flowt.");
  localStorage.setItem(notesKey, enabled ? "on" : "off");
  await syncNotes();
}
let webPlan: ReturnType<typeof taskPlan> = [];
const sent = new Set<string>();
async function checkBrowser() {
  if (!notesEnabled() || !valid() || !navigator.serviceWorker) return;
  const worker = await navigator.serviceWorker.getRegistration();
  if (!worker) return;
  for (const alarm of browserDue(webPlan, Date.now())) {
    const tag = "flowt.task." + scope + alarm.key;
    const stamp = alarm.at ? String(alarm.at) : new Date().toDateString();
    if (sent.has(tag + stamp) || localStorage.getItem(tag) === stamp) continue;
    sent.add(tag + stamp);
    try {
      await worker.showNotification(alarm.title, { body: alarm.body, tag, data: { tasks: true } });
      localStorage.setItem(tag, stamp);
    } finally {
      sent.delete(tag + stamp);
    }
  }
}
export function syncNotes(items?: MemoryItem[]) {
  return serial(async () => {
    if (!valid()) return;
    if (!items) {
      const db = await openNexus();
      items = (await loadNexus(db).finally(() => db.close())).items;
    }
    const plan = taskPlan(items, taskTime());
    if (!onPhone) {
      webPlan = plan;
      await checkBrowser();
      return;
    }
    const allowed = notesEnabled() && (await (requesting ?? phonePermission()));
    const wanted = allowed ? plan : [];
    const old = (await alarms.getPending()).notifications.filter((x) => x.id !== dailyId);
    const exact = wanted.length > 0 && (await exactAllowed());
    const used = new Set(old.map((x) => x.id));
    const keep = new Set<number>();
    const add: LocalNotificationSchema[] = [];
    let id = 2;
    for (const alarm of wanted) {
      const { at, time, title, body, note, key } = alarm;
      const same = old.find(
        (x) =>
          x.extra?.key === key &&
          x.extra?.scope === scope &&
          x.extra?.exact === exact &&
          x.extra?.time === time &&
          x.body === body &&
          x.title === title,
      );
      if (same) {
        keep.add(same.id);
        continue;
      }
      // Android may still have a late alarm queued. Preserve it above, but never create a past alert.
      if (at && at <= Date.now()) continue;
      while (used.has(id)) id++;
      const [hour, minute] = (time || "00:00").split(":").map(Number);
      add.push({
        id: id++,
        title,
        body,
        channelId: channel,
        smallIcon: 'ic_flowt_notification',
        schedule: at
          ? { at: new Date(at), allowWhileIdle: true }
          : { on: { hour, minute }, allowWhileIdle: true },
        extra: { note, key, at, time, scope, exact, tasks: true },
      });
    }
    const remove = old.filter((x) => !keep.has(x.id)).map(({ id }) => ({ id }));
    if (remove.length) await alarms.cancel({ notifications: remove });
    if (add.length && valid()) {
      await setup();
      await alarms.schedule({ notifications: add });
    }
    if (plan.length && notesEnabled() && !allowed) throw Error(taskPermissionMessage);
  });
}
export function clearPhone() {
  if (!onPhone) return Promise.resolve();
  return serial(async () => {
    const { notifications } = await alarms.getPending();
    if (notifications.length)
      await alarms.cancel({ notifications: notifications.map(({ id }) => ({ id })) });
    await alarms.removeAllDeliveredNotifications();
  });
}
export function initPhone() {
  if (!onPhone) {
    const refresh = () => void syncNotes().catch(() => {});
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("flowt-profile-update", refresh);
    window.setInterval(() => void checkBrowser().catch(() => {}), 15000);
    return;
  }
  // Clear the former speaking alarm without touching Drop alarms.
  void serial(async () => {
    const { notifications } = await alarms.getPending();
    if (notifications.some((alarm) => alarm.id === dailyId))
      await alarms.cancel({ notifications: [{ id: dailyId }] });
    const { notifications: delivered } = await alarms.getDeliveredNotifications();
    const old = delivered.filter((alarm) => alarm.id === dailyId);
    if (old.length) await alarms.removeDeliveredNotifications({ notifications: old });
  }).catch(() => {});
  void alarms.addListener("localNotificationActionPerformed", ({ notification }) => {
    const data = notification.extra;
    if (data?.scope === scope && valid())
      location.assign(data.tasks || data.note ? "/studio/notes?tasks=1" : "/studio/train");
  });
  function refresh() {
    void syncNotes().catch(() => {});
  }
  void App.addListener("resume", refresh);
  window.addEventListener("flowt-profile-update", refresh);
  refresh();
}
