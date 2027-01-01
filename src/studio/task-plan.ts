import type { MemoryItem } from "./nexus-store";
export type TaskAlarm = {
  key: string;
  title: string;
  body: string;
  at?: number;
  time?: string;
  note?: string;
};
export function taskPlan(items: MemoryItem[], time: string): TaskAlarm[] {
  const result: TaskAlarm[] = [];
  const names: string[] = [];
  for (const item of items) {
    if (item.task === "done" || (!item.task && !item.remindAt)) continue;
    const label = (item.body || item.title || "Task").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!item.remindAt) {
      names.push(label);
      continue;
    }
    for (const minutes of item.snoozed ? [0] : [30, 10, 0]) {
      const at = item.remindAt - minutes * 60000;
      result.push({
        key: JSON.stringify([item.id, item.remindAt, minutes]),
        note: item.id,
        at,
        title: minutes ? "Due in " + minutes + " minutes" : "Due now",
        body: label,
      });
    }
  }
  if (names.length) {
    const body =
      names.slice(0, 5).join(" · ") +
      (names.length > 5 ? " · +" + (names.length - 5) + " more" : "");
    result.push({
      key: "summary",
      title: names.length + " unfinished task" + (names.length === 1 ? "" : "s"),
      body,
      time,
    });
  }
  return result;
}

export function browserDue(plan: TaskAlarm[], now: number) {
  const date = new Date(now);
  return plan.filter((a) => {
    if (a.time) {
      const [hour, minute] = a.time.split(":").map(Number);
      date.setHours(hour, minute, 0, 0);
    }
    const elapsed = now - (a.at ?? date.getTime());
    return elapsed >= 0 && elapsed < 60000;
  });
}
