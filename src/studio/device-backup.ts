import {trackSkills} from '../../supabase/functions/flowt-api/track-skills'
import { z } from "zod";
import { get, keys, setMany, update } from "./library-store";
import { exportNexus, loadNexus, mergeImport, openNexus, parseImport } from "./nexus-store";
import { cacheHistory, expiry, readReviews, readSolo, restoreMissing } from "./practice-local";
import { listVoice, storePendingVoice } from "./nexus-voice";
import type { Result } from "./services";

const str = z.string(),
  num = z.number(),
  optional = str.optional(),
  n = num.optional();
const strings = str.array(),
  id = str.min(1).max(1024);
const config = z.object({
  track: z.enum(["train", "flow"]),
  itemId: id,
  title: str,
  subtitle: str,
  other: str,
  prompts: strings,
  context: str,
  benchmark: z.boolean().optional(),
  mode: z.enum(["call", "opener", "objection", "probing", "pitching", "closing", "permission", "follow-up", "gatekeeper", "ai-screener"]).optional(),
  salesTier: z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4),z.literal(5)]).optional(),
  scenarioId: optional,
  callKind: z.enum(["cold","sales"]).optional(),
  scenarioVersion: optional,
  level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
});
const skill = z.object({
  name: str,
  value: num,
  evidence: strings.optional(),
  issue: optional,
  impact: optional,
  correction: optional,
  nextDrill: optional,
});
const analytics = z.object({
  words: num,
  fillers: num,
  fillerRate: num,
  repeatedWords: z.object({ word: str, count: num }).array(),
  speakingSeconds: n,
  listeningSeconds: n,
  wordsPerMinute: n,
  elapsedPace: n,
  pauses: z
    .object({ count: num, perMinute: num, averageSeconds: num, longestSeconds: num })
    .optional(),
  targetAccuracy: z.object({ matched: num, total: num }).optional(),
  responseLatency: z.object({ medianMs: num, samples: num }).optional(),
  source: z.enum(["transcript", "mic-estimate", "recording-estimate"]),
});
const session = z.object({
  id,
  config,
  finishedAt: num,
  duration: num,
  turns: num,
  recording: z.boolean(),
  transcript: z
    .object({ speaker: z.enum(["coach", "user"]), text: str, startMs: n, endMs: n })
    .array(),
  score: z.object({
    source: z.literal("gemini"),
    status: z.enum(["failed", "scored", "insufficient_evidence"]),
    overall: num.nullable(),
    coachedFrom:optional,
    coachingTakes:z.object({first:num,last:num,prompt:num,cue:n,ratings:z.object({skill:z.enum(trackSkills),value:num,quote:str}).array().optional(),quote:optional,note:optional,advice:optional,verdict:z.enum(["applied","partly-applied","needs-practice"]).optional()}).array().optional(),
    coaching:z.object({suggestion:str,why:optional,example:str,quote:str,response:z.object({verdict:z.enum(["applied","needs-practice"]),note:str,quote:str,suggestion:str}).optional()}).optional(),
    goals:z.object({label:str,status:z.enum(["achieved","developing","unobserved"]),quote:optional,note:optional}).array().optional(),
    language:z.object({turn:num,kind:z.enum(["word","phrase","sentence"]),intent:str,target:str,quote:str,hint:str,meaning:optional,use:z.boolean()}).array().optional(),
    breakdown:z.object({task:strings,exercise:num,communication:num.nullable(),weight:num}).optional(),
    skills: skill.array(),
    coverage:z.object({eligible:z.boolean().optional(),uncertain:z.boolean().optional(),needsRecording:strings,events:z.object({word:str,second:num}).array().optional(),repaired:num.optional()}).optional(),
    notAssessed: strings.optional(),
    criteria: optional,
    feedback: str,
    exercise: str,
    repeated: strings.optional(),
    alternatives: strings.optional(),
    quote: optional,
    model: optional,
    audioAnalyzed: z.boolean().optional(),
    analytics: analytics.optional(),
    rubricVersion: optional,
  }),
});
const review = z.union([
  z.object({
    id,
    kind: z.literal("word"),
    phrase: str,
    meaning: optional,
    context: optional,
    at: num,
    due: num,
    passes: num,
    source: optional,
    retired: z.boolean().optional(),
  }),
  z.object({
    id,
    kind: z.enum(["recall", "mission", "explanation"]),
    cycle: str,
    at: num,
    result: z.enum(["remembered", "prompted", "reflection", "explained"]),
    text: optional,
    clip: optional,
  }),
]);
const page = num.int().nonnegative();
const book = z
  .object({
    id: str.regex(/^book:[a-f0-9-]{36}$/i),
    title: str,
    cover: z.string().regex(/^data:image\/(png|jpeg|webp);base64,/).optional().catch(undefined),
    page,
    marks: page.array(),
    sections: z.object({ page, title: str }).array().optional(),
    highlights: z.object({ page, start: page, end: page, note: str }).array().optional(),
    count: page,
    content: strings,
  })
  .refine(
    (b) =>
      b.count === b.content.length &&
      b.page < b.count &&
      b.marks.every((m) => m < b.count) &&
      (b.sections || []).every((s) => s.page < b.count) &&
      (b.highlights || []).every(
        (h) => h.page < b.count && h.start < h.end && h.end <= b.content[h.page].length,
      ),
  );
const clip = z.object({
  type: str.regex(/^audio\/(webm|ogg|mp4|wav|mpeg|aac|x-wav)(;[\w="., -]+)?$/i),
  data: z.base64(),
});
export const archive = z.object({
  format: z.literal("flowt-device-v1"),
  notes: str,
  books: book.array(),
  last: optional,
  reading: z.object({ title: str, page, time: num, seconds: num, feedback: str }).array().max(100),
  sessions: session.array(),
  reviews: review.array(),
  solo: z
    .object({ id, title: str, prompt: str, createdAt: num, duration: num, audio: clip.optional() })
    .array(),
  voice: z.object({ id, createdAt: num, transcribed: z.boolean().optional(), audio: clip }).array(),
});
const limit = 100 * 1024 * 1024;
async function encode(blob: Blob) {
  const data = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
  return { type: blob.type || "audio/webm", data };
}
function decode(c: z.infer<typeof clip>) {
  return new Blob([Uint8Array.from(atob(c.data), (v) => v.charCodeAt(0))], { type: c.type });
}
export async function deviceData(sessions: Result[], audio: boolean) {
  const db = await openNexus();
  let notes: string;
  try {
    notes = exportNexus(await loadNexus(db));
  } finally {
    db.close();
  }
  const books = [];
  for (const key of await keys()) {
    if (typeof key === "string" && key.startsWith("book:"))
      books.push({ ...(await get(key)), content: await get("text:" + key) });
  }
  const solo = [],
    voice = [];
  let bytes = 0;
  async function pack(blob: Blob) {
    bytes += blob.size;
    if (bytes > limit * 0.7)
      throw Error("Too much audio. Download recordings separately and export without audio.");
    return encode(blob);
  }
  for (const row of await readSolo())
    solo.push({ ...row, audio: audio && row.audio ? await pack(row.audio) : undefined });
  if (audio)
    for (const row of await listVoice()) voice.push({ ...row, audio: await pack(row.audio) });
  const data = archive.parse({
    format: "flowt-device-v1",
    books,
    last: await get("reader-last"),
    reading: (await get("reader-log")) || [],
    notes,
    sessions,
    reviews: await readReviews(),
    solo,
    voice,
  });
  return data
}
export async function downloadDevice(sessions: Result[], audio: boolean) {
  const data=await deviceData(sessions,audio)
  const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
  if (blob.size > limit) throw Error("Backup exceeds 100 MB. Export recordings separately.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "flowt-device-" + new Date().toISOString().slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export async function restoreDevice(file: File) {
  if (file.size > limit) throw Error("Backup exceeds 100 MB.");
  const data = archive.parse(JSON.parse(await file.text()));
  const notes = parseImport(data.notes);
  for (const rows of [
    notes.items,
    data.books,
    data.solo,
    data.voice,
    data.reviews,
    data.sessions,
  ]) {
    if (new Set(rows.map((r) => r.id)).size !== rows.length)
      throw Error("Duplicate IDs in backup.");
  }
  const now = Date.now();
  const valid = (created: number) => created <= now && created + expiry > now;
  const solo = data.solo.map((row) => ({
    ...row,
    audio: row.audio && valid(row.createdAt) ? decode(row.audio) : undefined,
  }));
  const voice = data.voice
    .filter((r) => valid(r.createdAt))
    .map((row) => ({ ...row, audio: decode(row.audio) }));
  if (
    !confirm(
      "Merge " +
        notes.items.length +
        " memories, " +
        data.books.length +
        " books and " +
        data.sessions.length +
        " practice sessions into this browser? Existing entries are kept. Only restore trusted files.",
    )
  )
    return "Cancelled.";
  const db = await openNexus();
  try {
    await mergeImport(db, notes);
  } finally {
    db.close();
  }
  for (const { content, ...b } of data.books) {
    if (!(await get(b.id)))
      await setMany([
        [b.id, b],
        ["text:" + b.id, content],
      ]);
  }
  if (data.last && data.books.some((b) => b.id === data.last))
    await update<string>("reader-last", (old) => old || data.last!);
  await update<typeof data.reading>("reader-log", (old) =>
    [...new Map([...data.reading, ...(old || [])].map((r) => [r.time, r])).values()]
      .sort((a, b) => b.time - a.time)
      .slice(0, 100),
  );
  await cacheHistory(data.sessions);
  await restoreMissing("reviews", data.reviews);
  await restoreMissing("solo", solo);
  const existing = new Set((await listVoice()).map((r) => r.id));
  for (const row of voice) if (!existing.has(row.id)) await storePendingVoice(row);
  return "Backup merged. Reload to refresh practice history.";
}
