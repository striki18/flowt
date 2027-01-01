import {taskPermissionMessage,askForTasks,onPhone,exactAllowed,allowExact,syncNotes} from './phone-reminders'
import {Suggestion,localDate,formatReminder,LinkArt,useHold} from './note-actions'
import {scope} from './account-session'
import {Artwork} from './art'
import { paginate } from "./pagination";
import { setMany, delMany } from "./library-store";
import { MemoryMap } from "./memory-map";
import { Study } from "./study";
import { extractReading } from "./reading";
import { DriveBackup } from "./nexus-drive";
import { calendarFile, captureKind, reminderSuggestion, reminderTime, suggestedTime } from "./nexus-reminders";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Link, useBlocker } from "react-router";
import { recognizeDrop } from "./drop-speech";
import { Icon } from "./layout";
import { descriptiveQuery, conceptLinks, duplicateOf, indexMemories } from "./nexus-search";
import { canPreview, fetchPageSnapshot } from "./nexus-link-extraction";
import {
  insertTranscript,
  deleteMemory, restoreMemory,
  deleteRecord,
  exportNexus,
  legacyNotesKey,
  loadNexus,
  makeMemory,
  mergeImport,
  migrateLegacy,
  normalizeUrl,
  openNexus,
  parseBookmarkHtml,
  parseImport,
  parseLegacyNotes,
  putRecord,
  related,
  topicsFor,
  updateMemory,
  type MemoryEdge,
  type MemoryItem,
  type NexusData,
} from "./nexus-store";

import {
  listVoice,
  markTranscribed,
  VOICE_TTL,
  storePendingVoice,
  clearPendingVoice,
  type PendingVoice,
} from "./nexus-voice";

type View = "notes" | "tasks" | "home" | "links" | "favourites" | "graph";
const empty: NexusData = { items: [], edges: [] };
const tabs: { id: View; label: string }[] = [
  { id: "home", label: "All" },
  { id: "notes", label: "Notes" },
  { id: "links", label: "Links" },
  { id: "favourites", label: "Favourites" },
  { id: "tasks", label: "Tasks" },
];
const quiet =
  "rounded-xl border border-border bg-card px-3 py-2 text-sm transition hover:bg-background disabled:opacity-40";
const action =
  "rounded-xl bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-40";
function download(name: string, content: string) {
  const url = URL.createObjectURL(
    new Blob([content], {
      type: name.endsWith(".ics") ? "text/calendar;charset=utf-8" : "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const displayDate = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
function AudioPlayer({ clip }: { clip: Blob }) {
  const [src, set] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(clip);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [clip]);
  return <audio controls preload="none" src={src || undefined} className="my-2 w-full" />;
}
function titleFor(item: MemoryItem) {
  return item.title || item.body.slice(0, 72) || item.url || "Untitled";
}
export function NotesPage() {
  const [data, setData] = useState<NexusData>(empty);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const graphId=new URLSearchParams(window.location.search).get("graph");
  const [view, setView] = useState<View>(graphId?"graph":new URLSearchParams(location.search).has("tasks")?"tasks":"home");
  const [expand, setExpand] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(graphId);
  const [capture, setCapture] = useState(() => {
    try {
      return localStorage.getItem("nexus.capture.draft"+scope) || "";
    } catch {
      return "";
    }
  });
  function changeCapture(value: string) {
    setCapture(value);
    try {
      localStorage.setItem("nexus.capture.draft"+scope, value);
    } catch {
      setError("Draft storage unavailable. Save this memory before leaving.");
    }
  }
  const [clock, setClock] = useState(Date.now);

  const [lateWarning,showLateWarning]=useState(false)
  function requestTaskAlerts(timed=false){
    void askForTasks().then(async()=>{
      if(onPhone&&timed)showLateWarning(!await exactAllowed())
      await syncNotes()
      setError(old=>old===taskPermissionMessage?"":old)
    }).catch(report)
  }
  const due = data.items.filter((item) => item.remindAt && item.remindAt <= clock);
  useEffect(() => {
    const tick = () => setClock(Date.now());
    const timer = setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const [proposal,propose]=useState<{id:string;when:string}|null>(null)
  const [menu,showMenu]=useState<MemoryItem|null>(null)
  const [deleted,remember]=useState<NexusData|null>(null)
  const sheet=useRef<HTMLDialogElement>(null)
  function openActions(item:MemoryItem){
    showMenu(item)
    if(!sheet.current?.open)sheet.current?.showModal()
  }
  const hold=useHold(openActions)
  useEffect(()=>{
    if(!deleted)return
    const timer=setTimeout(()=>remember(null),10000)
    return ()=>clearTimeout(timer)
  },[deleted])
  function undo(){
    if(!deleted)return
    void runAction(async()=>{
      await restoreMemory(connection(),deleted.items[0],deleted.edges)
      setData(await loadNexus(connection()))
      remember(null)
    })
  }
  function setTask(item:MemoryItem,task?:MemoryItem["task"]){
    if(task==="open")requestTaskAlerts()
    void runAction(async()=>{
      const saved=await updateMemory(connection(),item.id,current=>({
        ...current, task, remindAt:task==="open"?current.remindAt:undefined, snoozed:task==="open"?current.snoozed:undefined, updatedAt:Date.now()
      }))
      if(saved)showSavedItem(saved)
      propose(null)
    })
  }
  function schedule(item: MemoryItem, remindAt?: number, completed=false, snoozed=false) {
    if(remindAt)requestTaskAlerts(true)
    void runAction(async () => {
      const saved = await updateMemory(connection(), item.id, (current) => ({
        ...current,
        remindAt,
        snoozed:snoozed||undefined,
        task:completed?"done":"open",
        updatedAt: Date.now(),
      }));
      if (saved) showSavedItem(saved);
      propose(null)

      setClock(Date.now());
    });
  }
  function pin(item:MemoryItem){
    void runAction(async()=>{
      const saved=await updateMemory(connection(),item.id,current=>({...current,pinned:!current.pinned,updatedAt:Date.now()}))
      if(saved)showSavedItem(saved)
    })
  }
  function openReminder(item:MemoryItem){
    propose({id:item.id,when:item.remindAt?localDate(item.remindAt):suggestedTime(item.body)})
  }
  const [limit, setLimit] = useState(80);
  const feed = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [attachment, attach] = useState<File>();
  const [writable, setWritable] = useState(false);
  useEffect(()=>{
    if(writable&&ready)void syncNotes(data.items).catch(report)
  },[writable,ready,data.items])
  const shareSeen = useRef(false);
  useEffect(() => {
    const hash = location.hash;
    if (!ready || !writable || shareSeen.current || !hash.startsWith("#share-")) return;
    shareSeen.current = true;
    const id = hash.slice(7);
    history.replaceState(history.state, "", location.pathname + location.search);
    async function receive() {
      if (!/^[a-f0-9-]{36}$/.test(id))
        throw Error(
          id === "size" ? "Share one book up to 20 MB." : "Unable to receive this share.",
        );
      const cache = await caches.open("flowt-share-v1");
      const path = "/shared/" + id;
      const response = await cache.match(path);
      if (!response) throw Error("Share unavailable. Try sharing again.");
      const form = await response.formData();
      const text = [
        ...new Set(
          ["title", "text", "url"]
            .map((key) => form.get(key))
            .filter((v): v is string => typeof v === "string" && !!v.trim()),
        ),
      ].join("\n");
      const file = form.get("book");
      if (file instanceof File) attach(file);
      if (text) changeCapture([capture, text].filter(Boolean).join("\n"));
      await cache.delete(path);
      input.current?.focus();
    }
    void receive().catch(report);
  }, [ready, writable]);
  const [importOpen, setImportOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState<MemoryItem | null>(null);
  const [draftAudio, setDraftAudio] = useState<string>()
  useEffect(()=>()=>{if(draftAudio)URL.revokeObjectURL(draftAudio)},[draftAudio])
  const [status, setStatus] = useState("");
  const [pageStatus, setPageStatus] = useState<{ id: string; text: string; pending: boolean }>();
  const pageRequest = useRef<AbortController | null>(null);
  const [edgeTarget, setEdgeTarget] = useState("");
  const db = useRef<IDBDatabase | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const gesture = useRef<{pointer:number;x:number;at:number;cancel:boolean}|null>(null)
  const micPending = useRef(false)
  const discardClip = useRef(false)
  function finishVoice(cancel=false){
    discardClip.current=cancel
    if(rec.current?.state==="recording")rec.current.stop()
    else if(micPending.current)discardClip.current=true
  }
  const stream = useRef<MediaStream | null>(null);
  const [audioRows, setAudioRows] = useState<PendingVoice[]>([]);
  async function refreshAudio() {
    const saved = await listVoice();
    setAudioRows((old) => [
      ...old.filter(
        (r) =>
          r.temporary && r.createdAt + VOICE_TTL > Date.now() && !saved.some((x) => x.id === r.id),
      ),
      ...saved.map((row) => ({
        ...row,
        audio: old.find((r) => r.id === row.id)?.audio ?? row.audio,
      })),
    ]);
  }
  useEffect(() => {
    const refresh = () => void refreshAudio().catch(report);
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState(() => new Map<string, MemoryItem>());
  const writeQueue = useRef(Promise.resolve());
  const operation = useRef(false);
  const unsaved = !!(
    audioRows.some((r) => r.temporary) ||
    capture.trim() ||
    attachment ||
    drafts.size ||
    busy ||
    recording ||
    transcribing ||
    voiceDraft
  );
  const blocker = useBlocker(unsaved);

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm("Leave Drop with unsaved changes?")) blocker.proceed();
    else blocker.reset();
  }, [blocker]);

  useEffect(() => {
    if (!unsaved) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  function report(e: unknown) {
    setError(e instanceof Error ? e.message : "Drop could not save your changes.");
  }
  function connection() {
    if (!db.current || !writable) throw new Error("Drop storage is unavailable.");
    return db.current;
  }
  function enqueue(fn: () => Promise<void>) {
    const result = writeQueue.current.then(fn);
    writeQueue.current = result.catch(() => {});
    return result;
  }
  async function runAction(fn: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await enqueue(fn);
    } catch (e) {
      report(e);
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    let cancelled = false;
    let opened: IDBDatabase | undefined;
    async function initialize() {
      try {
        opened = await openNexus();
        if (cancelled) {
          opened.close();
          return;
        }
        db.current = opened;
        try {
          await migrateLegacy(opened);
        } catch {
          if (!cancelled)
            setError(
              "Could not migrate the original Drop. Download a copy under Import / export before reloading Drop.",
            );
        }
        const saved = await loadNexus(opened);
        try {
          await refreshAudio();
        } catch {
          if (!cancelled) setError("Could not recover pending voice audio.");
        }
        if (!cancelled) void navigator.storage?.persist?.().catch(() => {});
        if (!cancelled) {
          setData(saved);
          setWritable(true);
        }
      } catch (e) {
        if (!cancelled) {
          setWritable(false);
          report(e);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    }
    void initialize();
    return () => {
      cancelled = true;
      pageRequest.current?.abort();
      opened?.close();
      db.current = null;
      gesture.current=null
      if(micPending.current)discardClip.current=true
      if (rec.current?.state === "recording") {
        rec.current.stop();
      }
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  function showSavedItem(item: MemoryItem) {
    setData((old) => ({
      ...old,
      items: [item, ...old.items.filter((i) => i.id !== item.id)].sort(
        (a, b) => b.updatedAt - a.updatedAt,
      ),
    }));
  }
  async function saveItem(item: MemoryItem) {
    await putRecord(connection(), "items", item);
    showSavedItem(item);
  }
  function saveDraft(item: MemoryItem) {
    void enqueue(async () => {
      const { title, body, updatedAt, topics, favourite } = item;
      const saved = await updateMemory(connection(), item.id, (current) => ({
        ...current,
        title,
        body,
        updatedAt,
        topics,
        favourite,
      }));
      if (!saved) throw new Error("This memory was removed before the changes could be saved.");
      showSavedItem(saved);
      setDrafts((old) => {
        if (old.get(item.id) !== item) return old;
        const next = new Map(old);
        next.delete(item.id);
        return next;
      });
    }).catch(report);
  }
  function editItem(item: MemoryItem, changes: Partial<MemoryItem>) {
    const next = { ...item, ...changes, updatedAt: Date.now() };
    next.topics = topicsFor(next);
    setDrafts((old) => new Map(old).set(item.id, next));
    saveDraft(next);
  }
  function openSection(id:View){
    setView(id)
    setLimit(80)
    setSelected(null)
    setSearch("")
    setImportOpen(false)
  }
  function sent() {
    setSelected(null);
    setView("home");
    setSearch("");
    setLimit(80);
    requestAnimationFrame(() => {
      if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
    });
  }
  async function preview(item:MemoryItem){
    if(!item.url||!canPreview(new URL(item.url)))return
    try{
      const {image,...snapshot}=await fetchPageSnapshot(item.url,new AbortController().signal,'preview')
      if(!db.current)return
      await enqueue(async()=>{
        const saved=await updateMemory(connection(),item.id,current=>
          current.url===item.url&&!current.pageSnapshot?{...current,pageSnapshot:snapshot,previewImage:image}:undefined)
        if(saved)showSavedItem(saved)
      })
    }catch{/* A blocked preview leaves the saved link and local artwork intact. */}
  }
  function addText(value:string){
    const clean = value.trim();
    if ((!clean && !attachment) || recording || transcribing || operation.current || !ready || !writable) return;
    input.current?.blur();
    void runAction(async () => {
      if (attachment) {
        await addBook(attachment, clean);
        attach(undefined);
      } else {
        const link = clean.match(/https?:\/\/[^\s]+/i)?.[0]?.replace(/[.,;!?]+$/, "");
        const url = link && normalizeUrl(link);
        const item = url
          ? makeMemory("link", clean === link ? "" : clean, "", url)
          : makeMemory("note", clean);
        if(captureKind(clean)==="task"){item.task="open";requestTaskAlerts()}
        const when=reminderSuggestion(clean)
        await saveItem(item);
        propose(when===undefined?null:{id:item.id,when})
        if(item.url)void preview(item)
        setStatus(when===undefined?"Saved.":"Saved. Confirm the reminder time.")
      }
      sent();
      try {
        if (localStorage.getItem("nexus.capture.draft"+scope) === value)
          localStorage.removeItem("nexus.capture.draft"+scope);
      } catch {
        setError("Saved, but could not clear the temporary draft.");
      }
      setCapture((current) => (current === value ? "" : current));
    });
  }
  async function savePageText(item: MemoryItem) {
    const url = item.url;
    if (!url || pageRequest.current) return;
    const controller = new AbortController();
    pageRequest.current = controller;
    setPageStatus({ id: item.id, text: "Reading page…", pending: true });
    let text = "Page text saved on this device.";
    try {
      const snapshot = await fetchPageSnapshot(url, controller.signal);
      await enqueue(async () => {
        if (controller.signal.aborted) return;
        let keptPreviousCopy = false;
        const saved = await updateMemory(connection(), item.id, (current) => {
          if (current.url !== url || current.kind === "note" || controller.signal.aborted) return;
          if (!snapshot.articleText && current.pageSnapshot?.articleText) {
            keptPreviousCopy = true;
            return;
          }
          return { ...current, pageSnapshot: snapshot };
        });
        if (saved) {
          showSavedItem(saved);
          if (!snapshot.articleText)
            text = "Page details saved. No readable article text was found.";
        } else {
          text = keptPreviousCopy
            ? "No readable article text was found. Your previous copy is still saved."
            : "The saved link changed before page text could be added.";
        }
      });
    } catch (error) {
      text = error instanceof Error ? error.message : "Drop could not save this page.";
    } finally {
      pageRequest.current = null;
      if (!controller.signal.aborted) setPageStatus({ id: item.id, text, pending: false });
    }
  }
  async function transcribe(pending: PendingVoice) {
    setTranscribing(true);
    setStatus("Transcribing on device…");
    try {
      if (!(await listVoice()).some((r) => r.id === pending.id && !r.transcribed)) {
        await refreshAudio();
        setStatus("Recording expired or already processed.");
        return;
      }
      const {text,uncertain,timeHint} = await recognizeDrop(pending.audio);
      if (!text) throw new Error("No words were detected.");
      const item = { ...makeMemory("note", text), id: pending.id, createdAt: pending.createdAt };
      setVoiceDraft(item);
      setStatus("");
      const explicit=captureKind(text)==="reminder"
      const recordedAt=new Date(item.createdAt)
      // A recognised reminder command goes straight to confirmation when
      // its date and time are available.
      if(explicit&&(reminderTime(text,recordedAt)!==undefined||timeHint)){
        await saveVoiceDraft(item,timeHint)
        return
      }
      const missingTime=explicit&&reminderTime(text,recordedAt)===undefined
      if(uncertain||missingTime||timeHint){
        setDraftAudio(URL.createObjectURL(pending.audio))
        sent()
        return
      }
      await saveVoiceDraft(item);
    } catch (e) {
      setStatus(
        (e instanceof Error ? e.message : "Transcription failed.") +
          " Your recording remains on this device. Tap Transcribe to retry.",
      );
    } finally {
      setTranscribing(false);
    }
  }
  function saveVoiceDraft(item: MemoryItem, recoveredTime?:string) {
    return runAction(async () => {
      const kind=captureKind(item.body)
      if(!recoveredTime&&kind==="task")requestTaskAlerts()
      showSavedItem(await insertTranscript(connection(), !recoveredTime&&kind==="task"?{...item,task:"open"}:item));
      await markTranscribed(item.id);
      await refreshAudio();
      setVoiceDraft(null);
      setDraftAudio(undefined);
      const recorded = new Date(item.createdAt)
      const clock = recoveredTime ?? item.body
      const due = reminderTime(clock, recorded)
      const when = !recoveredTime && kind !== "reminder" ? undefined
        : due && due > Date.now() ? localDate(due) : ""
      propose(when===undefined?null:{id:item.id,when})
      sent();
      setStatus(when===undefined?"Voice note saved.":"Confirm reminder time");
    });
  }
  async function startRecording() {
    if (recording || transcribing || rec.current || micPending.current) return;
    micPending.current=true
    discardClip.current=false
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
        throw new Error("Microphone is unavailable in this browser.");
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      if(discardClip.current||!db.current){
        mic.getTracks().forEach(t=>t.stop())
        setStatus("Recording cancelled.")
        return
      }
      stream.current = mic;
      const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((m) =>
        MediaRecorder.isTypeSupported(m),
      );
      const recorder = new MediaRecorder(mic, mime ? { mimeType: mime } : undefined);
      const parts: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      recorder.onstop = async () => {
        mic.getTracks().forEach((t) => t.stop());
        rec.current = null;
        stream.current = null;
        setRecording(false);
        if(discardClip.current){setStatus("Recording cancelled.");return}
        const audio = new Blob(parts, { type: recorder.mimeType });
        if (!audio.size) return;
        const pending = { id: crypto.randomUUID(), audio, createdAt: Date.now() };
        try {
          await storePendingVoice(pending);
        } catch {
          setAudioRows((old) => [{ ...pending, temporary: true }, ...old]);
          setError("Recording storage failed. Download the temporary audio before leaving.");
          return;
        }
        await refreshAudio().catch(report);
        sent();
        if (audio.size > 8_000_000) {
          setStatus("Saved locally. This recording exceeds the 8 MB transcription limit.");
          return;
        }
        if (!db.current) return;
        void transcribe(pending);
      };
      recorder.onerror = () => setStatus("Recording failed.");
      recorder.start(1000);
      rec.current = recorder;
      stream.current = mic;
      setRecording(true);
      setStatus(gesture.current?"Release to send · Slide left to cancel":"Listening…");
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      setStatus(e instanceof Error ? e.message : "Unable to record.");
    } finally {micPending.current=false}
  }
  function removeItem(item: MemoryItem) {
    if (!window.confirm("Delete this memory and its connections?")) return;
    void runAction(async () => {
      await deleteMemory(connection(), item.id);
      remember({items:[item],edges:data.edges.filter(e=>e.a===item.id||e.b===item.id)})
      propose(null)
      setData((old) => ({
        items: old.items.filter((i) => i.id !== item.id),
        edges: old.edges.filter((e) => e.a !== item.id && e.b !== item.id),
      }));
      setSelected((current) => (current === item.id ? null : current));
    });
  }
  function addEdge(a: string, b: string, dismissed = false) {
    const prior = data.edges.find((e) => [e.a, e.b].includes(a) && [e.a, e.b].includes(b));
    if (a === b || (prior && !prior.dismissed)) return;
    void runAction(async () => {
      const edge: MemoryEdge = {
        id: prior?.id ?? crypto.randomUUID(),
        a,
        b,
        manual: !dismissed,
        dismissed,
      };
      await putRecord(connection(), "edges", edge);
      setData((old) => ({ ...old, edges: [...old.edges.filter((e) => e.id !== edge.id), edge] }));
      setEdgeTarget("");
    });
  }
  function removeEdge(edge: MemoryEdge) {
    void runAction(async () => {
      await deleteRecord(connection(), "edges", edge.id);
      setData((old) => ({ ...old, edges: old.edges.filter((e) => e.id !== edge.id) }));
    });
  }
  async function addBook(file: File, caption: string) {
    let cover:string|undefined;
    const source = await extractReading(file,uri=>{cover=uri});
    const { content, sections } = paginate(source);
    if (!content.length) throw Error("No readable text found.");
    const item = makeMemory("note", caption || content[0], file.name);
    const id = "book:" + item.id;
    item.bookId = id;
    await setMany([
      [id, { id, cover, title: file.name, page: 0, marks: [], sections, count: content.length }],
      ["text:" + id, content],
    ]);
    try {
      await saveItem(item);
    } catch (e) {
      await delMany([id, "text:" + id]);
      throw e;
    }
    setStatus("Added to Read.");
  }
  function importReading(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void runAction(async () => {
      const text = await extractReading(file);
      if (
        data.items.some((i) => i.body === text) &&
        !confirm("This text already exists. Save another copy?")
      )
        return;
      const item = makeMemory("note", text, "Reading · " + file.name);
      await saveItem(item);
      focus(item.id);
      setView("home");
      setImportOpen(false);
      setStatus("Extracted text saved locally. Check the source for layout and missing pages.");
    });
  }
  function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void runAction(async () => {
      const storage = connection();
      const source = await file.text();
      const bookmarks = /\.html?$/i.test(file.name);
      const imported = bookmarks
        ? { items: parseBookmarkHtml(source), edges: [] }
        : source.trimStart().startsWith("[")
          ? { items: parseLegacyNotes(source), edges: [] }
          : parseImport(source);
      const { added, copies, pagesRestored } = await mergeImport(storage, imported);
      setData(await loadNexus(storage));
      const recovery = copies
        ? copies + " conflicting versions were restored as separate copies."
        : "Existing memories were kept.";
      const restoredPages = pagesRestored
        ? " Saved page text restored for " +
          pagesRestored +
          " existing " +
          (pagesRestored === 1 ? "memory." : "memories.")
        : "";
      setStatus(
        bookmarks
          ? added + " bookmarks imported."
          : added + " memories restored. " + recovery + restoredPages,
      );
      setImportOpen(false);
    });
  }
  async function downloadBackup() {
    if (busy || !ready || !db.current) return;
    setError("");
    try {
      await writeQueue.current;
      if (db.current)
        download(
          "notes-backup-" + new Date().toISOString().slice(0, 10) + ".json",
          exportNexus(await loadNexus(db.current)),
        );
    } catch (e) {
      report(e);
    }
  }
  function downloadOriginalNotes() {
    try {
      const raw = localStorage.getItem(legacyNotesKey);
      if (raw === null) throw new Error("No original Drop data was found in this browser.");
      download("flowt-original-notes.json", raw);
    } catch (e) {
      report(e);
    }
  }
  const savedActive = data.items.find((i) => i.id === selected);
  const activeDraft = selected ? drafts.get(selected) : undefined;
  const active = activeDraft
    ? { ...activeDraft, pageSnapshot: savedActive?.pageSnapshot }
    : savedActive;
  const hasDrafts = drafts.size > 0;
  const disabled = !ready || !writable || busy;
  const searching = search.trim().length > 0;
  const searchLibrary = useMemo(
    () => (searching ? indexMemories(data.items) : null),
    [data.items, searching],
  );
  const visible = useMemo(() => {
    const items = searchLibrary ? searchLibrary(expand?descriptiveQuery(search):search, expand) : data.items;
    if (searching) return items;
    if (view === "notes") return items.filter(i=>!i.task && !i.remindAt && !i.bookId && !i.url);
    if (view === "tasks") return items.filter(i=>!!i.task);
    if (view === "links") return items.filter((i) => !!i.url);
    if (view === "favourites") return items.filter((i) => i.favourite || i.kind === "bookmark");
    return items;
  }, [data.items, search, searchLibrary, view, expand]);
  const timeline = useMemo(() => {
    const clips = new Map(audioRows.map((row) => [row.id, row]));
    const ids = new Set(data.items.map((i) => i.id));
    const entries: { id: string; createdAt: number; item?: MemoryItem; clip?: PendingVoice }[] =
      visible.map((item) => ({
        id: item.id,
        item,
        createdAt: item.createdAt,
        clip: clips.get(item.id),
      }));
    if (view === "home" && !searching)
      for (const clip of audioRows)
        if (!ids.has(clip.id)) entries.push({ id: clip.id, clip, createdAt: clip.createdAt });
    return searching ? entries : entries.sort((a, b) => a.createdAt - b.createdAt);
  }, [audioRows, data.items, visible, searching, view]);
  const pinned=!searching&&view==='home'?data.items.filter(item=>item.pinned):[]
  useEffect(()=>{
    if(proposal)requestAnimationFrame(()=>feed.current?.querySelector('.drop-reminder-proposal')?.scrollIntoView({block:'nearest'}))
  },[proposal])
  const shown = searching ? timeline.slice(0, limit) : timeline.slice(-limit);
  useEffect(() => {
    if (ready && !selected && feed.current)
      feed.current.scrollTop = searching ? 0 : feed.current.scrollHeight;
  }, [ready, view, search, selected]);

  useEffect(() => {
    if (!status || recording || status.includes("Retry") || status.includes("failed")) return;
    const id = setTimeout(() => setStatus(""), 5000);
    return () => clearTimeout(id);
  }, [status, recording]);
  useEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = Math.min(120, input.current.scrollHeight) + "px";
    }
  }, [capture, view, selected]);
  const duplicate = useMemo(
    () => duplicateOf(capture, normalizeUrl(capture), data.items),
    [capture, data.items],
  );
  const [hint,setHint]=useState<MemoryItem>()
  useEffect(()=>{
    setHint(undefined)
    if(duplicate||capture.trim().length<5||attachment||recording||active)return
    const timer=setTimeout(()=>{
      const sample=makeMemory('note',capture)
      const match=related(sample,data.items,1)[0]?.item
      if(match)setHint(match)
    },300)
    return ()=>clearTimeout(timer)
  },[capture,data.items,duplicate,attachment,recording,active])
  const connections = useMemo(() => {
    if (!active) return [];
    const edges = data.edges.filter((e) => e.a === active.id || e.b === active.id);
    const peers = new Map(edges.map((e) => [e.a === active.id ? e.b : e.a, e]));
    const manual = data.items
      .filter((i) => peers.has(i.id) && !peers.get(i.id)?.dismissed)
      .map((item) => ({ item, edge: peers.get(item.id), reason: "Connected by you" }));
    const inferred = related(
      active,
      data.items.filter((i) => !peers.has(i.id)),
      data.items.length,
    ).map(({ item, shared }) => ({
      item,
      edge: undefined,
      reason: "Shared topics · " + shared.join(", "),
    }));
    const matched = new Set(inferred.map((link) => link.item.id));
    const concepts = conceptLinks(
      active,
      data.items.filter((i) => !peers.has(i.id) && !matched.has(i.id)),
    ).map(({ item, links }) => ({
      item,
      edge: undefined,
      reason: "Related concepts · " + links.join(", "),
    }));
    return [...manual, ...inferred, ...concepts];
  }, [active, data]);
  const focus = (id: string) => {
    setSelected(id);
  };
  return (
    <div data-library={view} data-phone-drop={onPhone||undefined}
      className={
        view !== "graph" && !active && !importOpen
          ? "library-shell mx-auto max-w-3xl"
          : "mx-auto max-w-4xl space-y-4 pb-12"
      }
    >
      <title>Drop — Flowt</title>
      <div className="drop-header flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 font-display text-4xl">{view==="home"?"Drop":view==="graph"?"Graph":tabs.find(tab=>tab.id===view)?.label}</h1>
        <div className="flex items-center gap-4">
          <button aria-label="Import / export" title="Import / export" disabled={recording} className="grid min-h-11 min-w-11 place-items-center text-sm" onClick={() => setImportOpen((v) => !v)}>
            <svg className="sm:hidden" width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M7 20V4m-4 4 4-4 4 4m6-4v16m4-4-4 4-4-4"/></svg>
            <span className="hidden sm:inline">Import / export</span>
          </button>
          <button className="flex items-center gap-2 min-h-11 text-sm font-medium text-primary" disabled={recording||!!voiceDraft||transcribing||busy}
            aria-pressed={view==="graph"} onClick={()=>openSection(view==="graph"?"home":"graph")}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.7">
              <circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M11 8 6 15m7-7 5 7M8 18h8"/>
            </svg>{view==="graph"?"All notes":"Graph"}
          </button>
        </div>
      </div>
      {!active&&view!=="graph"&&(
              <input
                id="nexus-search"
                aria-label="Search notes, links and tasks"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setLimit(80);
                }}
                placeholder="Search notes, links & tasks…"
                className="w-full rounded-xl border border-border bg-card px-4 py-3 text-sm"
              />
      )}
      {(!onPhone||(!active&&!importOpen&&view!=="graph"))&&<nav
        aria-label="Drop sections"
        className="studio-segments drop-segments"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            title={tab.label}
            type="button"
            disabled={recording || !!voiceDraft || transcribing || busy}
            aria-pressed={view === tab.id}
            onClick={()=>openSection(tab.id)}

          >
            {tab.label}
          </button>
        ))}
      </nav>}
      {!onPhone && view === "tasks" && !searching && !active && !recording && due.length > 0 && (
        <details className="settings-group drop-due">
          <summary><Icon name="bell" size={18}/>Due tasks <span className="text-muted">{due.length}</span></summary>
          <div className="max-h-32 overflow-auto">
          {due.map(item=><div key={item.id} className="drop-due-row">
            <button className="min-w-0 truncate text-left" onClick={()=>focus(item.id)}>{titleFor(item)}</button>
            <button className="drop-icon-action" aria-label={'Mark due task done: '+titleFor(item)} disabled={disabled} onClick={()=>schedule(item,undefined,true)}>Done</button>
          </div>)}
          </div>
        </details>
      )}
      {lateWarning&&<button className="text-sm underline" onClick={()=>void allowExact()}>Allow precise alerts in Android settings</button>}
      {deleted&&<div role="status" className="flex items-center justify-between text-sm">Note deleted<button disabled={disabled} className={quiet} onClick={undo}>Undo</button></div>}
      <dialog ref={sheet} aria-label="Message actions" onClose={()=>showMenu(null)} className="drop-action-menu fixed inset-0 m-auto w-[min(88vw,320px)] rounded-2xl bg-card p-2 text-foreground backdrop:bg-black/30">
        {menu&&<div className="grid" onClick={()=>sheet.current?.close()}>
          {menu.task==='open'&&(!onPhone||!menu.remindAt)&&<button className="drop-menu-row" onClick={()=>setTask(menu,'done')}>Done</button>}
          {menu.remindAt&&menu.task!=='done'&&<button className="drop-menu-row" onClick={()=>schedule(menu,Date.now()+10*60000,false,true)}><Icon name="clock"/> Snooze 10 min</button>}
          <button className="drop-menu-row" onClick={()=>pin(menu)}><Icon name="pin"/> {menu.pinned?'Unpin':'Pin'}</button>
          <button className="drop-menu-row" onClick={()=>openReminder(menu)}><Icon name="bell"/> {menu.remindAt?'Edit reminder':'Convert to reminder'}</button>
          <button className="drop-menu-row" onClick={()=>focus(menu.id)}>Edit</button>
          {!menu.bookId&&(!onPhone||!menu.remindAt)&&<button className="drop-menu-row" onClick={()=>setTask(menu,menu.task?undefined:"open")}>{menu.task?"Remove task":"Make task"}</button>}
          <button className="drop-menu-row" onClick={()=>editItem(menu,{favourite:!menu.favourite})}>{menu.favourite?'Remove favourite':'Favourite'}</button>
          <button className="drop-menu-row" onClick={async()=>{
            try{await navigator.clipboard.writeText([menu.body||menu.title,menu.url&&!menu.body.includes(menu.url)?menu.url:''].filter(Boolean).join(' '));setStatus("Copied")}
            catch{setError("Unable to copy this message.")}
          }}>Copy</button>
          <button className="drop-menu-row text-red-600" onClick={()=>removeItem(menu)}>Delete</button>
          <button className="drop-menu-row">Cancel</button>
        </div>}
      </dialog>
      {status && (!onPhone||status!=="Saved.") && (
        <p role="status" className="text-xs text-muted">
          {status}
        </p>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-red-300 px-3 py-3 text-sm">
          {error}{" "}
          <button onClick={() => setError("")} className="ml-2 underline">
            Dismiss
          </button>
        </div>
      )}
      {hasDrafts && error && (
        <button
          className={quiet}
          disabled={disabled}
          onClick={() => {
            setError("");
            drafts.forEach(saveDraft);
          }}
        >
          Retry unsaved edits
        </button>
      )}
      {!ready && <p className="text-sm text-muted">Opening your memory library…</p>}
      {importOpen && (
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="font-medium">Your data belongs to you</h2>
          <div className="space-y-2">
            <label className={quiet + " inline-block cursor-pointer"}>
              Import reading material
              <input
                type="file"
                aria-label="Import reading material"
                className="sr-only"
                disabled={disabled}
                accept=".pdf,.txt,.md"
                onChange={importReading}
              />
            </label>
            <p className="text-xs text-muted">
              PDF, TXT or Markdown · Local text extraction only. Image-only pages are skipped.
              Original files are not stored.
            </p>
          </div>
          <p className="text-sm text-muted">
            Backups include memories, saved page text, reminders and connections. Keep the JSON
            private. Audio, original files and Read books are excluded.
          </p>
          <details className="text-sm">
            <summary>Restore on another device</summary>
            <p>
              Choose Import file to merge a backup. Conflicting edits stay as copies. You can also
              import original Drop JSON or browser bookmarks in HTML.
            </p>
          </details>
          <div className="flex flex-wrap items-center gap-3">
            <button
              className={quiet}
              disabled={busy || !ready || !db.current}
              onClick={() => void downloadBackup()}
            >
              Download backup
            </button>
            <button className={quiet} onClick={downloadOriginalNotes}>
              Download original Drop
            </button>
            <label className={quiet}>
              Import file{" "}
              <input
                aria-label="Import bookmarks or Drop backup"
                type="file"
                disabled={disabled || hasDrafts}
                accept=".html,.htm,.json"
                className="sr-only"
                onChange={(e) => void importFile(e)}
              />
            </label>
          </div>
        </section>
      )}
      <DriveBackup
        open={importOpen}
        data={data}
        connection={connection}
        onRestore={setData}
        disabled={disabled || hasDrafts}
      />
      {view === "graph" ? (
        <MemoryMap
          data={data}
          selected={selected}
          select={setSelected}
          search={search}
          change={setSearch}
          matches={visible}
          links={connections}
          open={() => setView("home")}
          dismiss={(a, b) => addEdge(a, b, true)}
          disabled={disabled}
        />
      ) : (
        <>
          {!active && (
            <section className="library-stream min-w-0">
              {searching && (
                <label className="mb-3 flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={expand}
                    onChange={(e) => setExpand(e.target.checked)}
                  />{" "}
                  Include related words and synonyms
                </label>
              )}
              {pinned.length>0&&<details className="drop-pins"><summary><Icon name="pin"/>Pinned <span>{pinned.length}</span></summary>
                {pinned.map(item=><button key={item.id} className="drop-pin-link" type="button" onClick={()=>focus(item.id)}>{titleFor(item)}</button>)}
              </details>}
              <div
                ref={feed}
                className={searching ? "library-feed search-results" : "library-feed"}
                aria-label="Saved messages"
              >
                {timeline.length > limit && !searching && (
                  <button
                    className={quiet}
                    onClick={() => {
                      const el = feed.current!,
                        before = el.scrollHeight;
                      setLimit(limit + 80);
                      requestAnimationFrame(() => (el.scrollTop += el.scrollHeight - before));
                    }}
                  >
                    Earlier notes
                  </button>
                )}
                {!shown.length && (
                  <p className="my-auto py-10 text-center text-sm text-muted" role="status">
                    {searching
                      ? "No memories match your search."
                      : view === "home"
                        ? "Send yourself a thought, link or book."
                        : view === "tasks" ? "No tasks yet." : "Nothing here yet."}
                  </p>
                )}
                {shown.map(({ item, id, clip: row, createdAt }, i) => (
                  <div key={id}>
                    {!searching &&
                      (!i || displayDate(shown[i - 1].createdAt) !== displayDate(createdAt)) && (
                        <p className="drop-date text-center text-xs text-muted">
                          {displayDate(createdAt) === displayDate(clock)
                            ? "Today"
                            : displayDate(createdAt)}
                        </p>
                      )}
                    <div {...(item&&!disabled&&!recording&&!transcribing&&!voiceDraft?hold(item):{})} className="library-message select-none drop-card" data-task={item?.task} data-kind={item?.bookId?'book':item?.url?'link':row?'audio':'note'}>
                      {view==='favourites'&&!onPhone&&<Artwork title={item?.title||item?.url||'Voice'} banner/>}
                      {!onPhone&&item?.task&&<button type="button" role="checkbox" aria-checked={item.task==="done"} aria-label={(item.task==="done"?"Reopen ":"Complete ")+titleFor(item)} className="task-check" disabled={disabled} onClick={()=>setTask(item,item.task==="open"?"done":"open")}>
                        <span aria-hidden="true">{item.task==="done"?"✓":""}</span>
                      </button>}
                      {item?.bookId ? (
                        <>
                          <Link className="drop-entry-copy block text-left" to={"/studio/read?book="+encodeURIComponent(item.bookId)}>
                            <strong className="block font-medium">{titleFor(item)}</strong>
                            <span className="line-clamp-3 whitespace-pre-wrap">{item.body.slice(0,500)}</span>
                            <span className="mt-2 block text-sm font-medium text-primary">Open in Read →</span>
                          </Link>
                        </>
                      ) : item && (
                        <button
                          aria-label={[
                            titleFor(item),
                            item.url,
                            item.body.startsWith(item.title) ? null : item.body.slice(0, 120),
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          className="drop-entry-copy w-full text-left message-text"
                          disabled={recording || transcribing || !!voiceDraft}
                          onClick={() => focus(item.id)}
                        >
                          {item.url&&<span className="link-story">
                            {(onPhone||view!=='favourites')&&<LinkArt item={item} fallback={<Artwork title={item.url} banner/>}/>}
                            {(item.pageSnapshot?.title||titleFor(item))!==item.url.split('/')[2]&&<span className="link-domain">{item.url.split('/')[2]}</span>}

                            {view!=="home"&&item.pageSnapshot?.description&&<span className="line-clamp-2 text-sm text-muted">{item.pageSnapshot.description}</span>}
                          </span>}
                          {(item.url ||
                            item.bookId ||
                            !item.body ||
                            !item.body.startsWith(item.title)) && (
                            <strong className="block font-medium">{item.pageSnapshot?.title||titleFor(item)}</strong>
                          )}
                          {item.url && !item.body.includes(item.url) && (
                            <span className="block truncate text-sm text-primary underline">
                              {item.url}
                            </span>
                          )}
                          {item.body && (
                            <span className="line-clamp-3 whitespace-pre-wrap">
                              {item.body.slice(0, 900)}
                            </span>
                          )}
                        </button>
                      )}

                      {item&&proposal?.id===item.id?
                        <Suggestion key={item.id+proposal.when} initial={proposal.when} existing={!!item.remindAt} allowCompletion={!onPhone} disabled={disabled} save={(at,done)=>schedule(item,at,done)} dismiss={()=>propose(null)}/>:
                        item?.remindAt&&<button className="drop-reminder" aria-label={onPhone&&item.remindAt<=clock?"Reminder time passed":"Scheduled reminder"} disabled={disabled} onClick={()=>openReminder(item)}>
                          {!onPhone&&<Icon name="bell" size={15}/>}<span><strong>{formatReminder(item.remindAt)}</strong>
                          {onPhone&&item.remindAt<=clock?<small>Time passed</small>:item.snoozed&&<small>Snoozed · one alert</small>}</span>
                        </button>}
                      {row && (
                        <div className="text-xs">
                          <AudioPlayer clip={row.audio} />{" "}
                          <p>
                            {row.temporary
                              ? "Unsaved audio"
                              : row.transcribed
                                ? "Transcribed"
                                : "Pending transcription"}{" "}
                            · {new Date(row.createdAt).toLocaleString()}
                          </p>
                          <p className="mt-1 text-muted">
                            Expires {new Date(row.createdAt + VOICE_TTL).toLocaleString()}
                            {row.audio.size > 8_000_000 ? " · Over 8 MB, download only" : ""}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {!row.transcribed && !row.temporary && row.audio.size <= 8_000_000 && (
                              <button
                                className={quiet}
                                disabled={disabled || transcribing || recording || !!voiceDraft}
                                onClick={() => void transcribe(row)}
                              >
                                Transcribe saved recording
                              </button>
                            )}
                            <button
                              className={quiet}
                              onClick={() => {
                                if (Date.now() >= row.createdAt + VOICE_TTL) {
                                  void refreshAudio().catch(report);
                                  return;
                                }
                                const url = URL.createObjectURL(row.audio);
                                const a = document.createElement("a");
                                a.href = url;
                                a.download =
                                  "notes-voice-" +
                                  row.id +
                                  (row.audio.type.includes("mp4")
                                    ? ".m4a"
                                    : row.audio.type.includes("ogg")
                                      ? ".ogg"
                                      : ".webm");
                                a.click();
                                setTimeout(() => URL.revokeObjectURL(url), 1000);
                              }}
                            >
                              Download audio
                            </button>
                            <button
                              className={quiet}
                              disabled={disabled || transcribing}
                              onClick={() => {
                                if (window.confirm("Discard this recording?"))
                                  void runAction(async () => {
                                    if (!row.temporary) await clearPendingVoice(row.id);
                                    setAudioRows((old) => old.filter((r) => r.id !== row.id));
                                    setStatus("Recording discarded.");
                                  });
                              }}
                            >
                              Discard audio
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="drop-footer"><div className="drop-meta flex items-center gap-2 text-[11px] text-muted">
                        {item?.pinned&&<span className="drop-pinned"><Icon name="pin"/>Pinned</span>}
                        {!onPhone&&item?.favourite&&<span>★</span>}
                        <time>
                          {new Date(createdAt).toLocaleString(undefined, {
                            ...(searching ? { month: "short", day: "numeric" } : {}),
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>
                      {item&&<div className="drop-action-strip">
                        {onPhone&&item.favourite&&<span className="drop-status-icon drop-status-star" role="img" aria-label="Favourite" title="Favourite"><Icon name="star" size={16}/></span>}
                        {onPhone&&item.task&&!item.remindAt&&<button type="button" aria-label={(item.task==='done'?'Reopen ':'Mark done: ')+titleFor(item)} className="drop-status-task" disabled={disabled||recording||transcribing||!!voiceDraft} onClick={()=>setTask(item,item.task==='open'?'done':'open')}><Icon name="task" size={20}/><span>{item.task==='done'?'Reopen':'Mark done'}</span></button>}
                        {(onPhone?!!item.remindAt:item.task==='open'&&!item.remindAt)&&<button type="button" className={'drop-icon-action'+(onPhone?' drop-status-bell':'')} aria-label={item.remindAt?'Edit scheduled reminder':'Set task time'} title={item.remindAt?'Edit scheduled reminder':'Set task time'} disabled={disabled||recording||transcribing||!!voiceDraft} onClick={()=>openReminder(item)}><Icon name="bell" size={20}/></button>}
                        {item&&<button type="button" className="drop-icon-action drop-more" aria-label={'Actions for '+titleFor(item)} title="Actions"
                          disabled={disabled||recording||transcribing||!!voiceDraft}
                          onClick={()=>openActions(item)}><Icon name="more" size={18}/></button>}
                      </div>}
                      </div>
                    </div>
                  </div>
                ))}
                {timeline.length > limit && searching && (
                  <button className={quiet} onClick={() => setLimit(limit + 80)}>
                    More results
                  </button>
                )}
              </div>
            </section>
          )}
          {active && (
            <section className="min-w-0">
              <div className="flex items-center justify-between pb-3">
                <button className={quiet} onClick={() => setSelected(null)}>
                  ← Back
                </button>
                <button
                  className={quiet}
                  disabled={disabled}
                  aria-pressed={!!active.favourite}
                  onClick={() => editItem(active, { favourite: !active.favourite })}
                >
                  {active.favourite ? "★ Favourite" : "☆ Favourite"}
                </button>
              </div>
              <div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs capitalize tracking-wide text-muted">
                    {active.kind}
                    {active.legacyCategory ? " · " + active.legacyCategory : ""} ·{" "}
                    {drafts.has(active.id) ? "Unsaved edits" : "Saved locally"}
                  </span>
                  <button
                    className="text-xs text-muted underline"
                    disabled={disabled || drafts.has(active.id)}
                    onClick={() => removeItem(active)}
                  >
                    Delete
                  </button>
                </div>

                <input
                  aria-label="Memory title"
                  disabled={disabled}
                  value={active.title}
                  onChange={(e) => editItem(active, { title: e.target.value })}
                  className="w-full bg-transparent font-display text-2xl outline-none"
                  placeholder="Untitled"
                />
                {active.url && (
                  <a
                    href={active.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block break-all text-sm text-primary underline"
                  >
                    {active.url}
                  </a>
                )}
                <textarea
                  aria-label="Memory body"
                  disabled={disabled}
                  rows={8}
                  value={active.body}
                  onChange={(e) => editItem(active, { body: e.target.value })}
                  placeholder="Add a thought…"
                  className="w-full resize-y bg-transparent text-sm leading-7 outline-none"
                />
                {!active.bookId&&<button className={quiet} disabled={disabled} onClick={()=>setTask(active,active.task?undefined:"open")}>{active.task?"Remove task":"Make task"}</button>}
                <Study
                  key={active.id + active.updatedAt}
                  disabled={disabled}
                  source={active.pageSnapshot?.articleText || active.body}
                />
                <details key={active.id} className="border-t border-border py-3 text-sm">
                  <summary className="cursor-pointer">
                    {active.remindAt
                      ? "Reminder · " + new Date(active.remindAt).toLocaleString()
                      : "Add reminder"}
                  </summary>
                  <div className="mt-3 space-y-2">
                    <Suggestion
                      key={active.id+":"+active.remindAt}
                      initial={active.remindAt?localDate(active.remindAt):suggestedTime(active.body)}
                      existing={!!active.remindAt}
                      allowCompletion={!onPhone}
                      disabled={disabled}
                      save={(at,done)=>schedule(active,at,done)}
                      dismiss={()=>setSelected(null)}
                    />
                    <div className="flex flex-wrap gap-2">
                      {active.remindAt && (
                        <>
                          <button
                            className={quiet}
                            onClick={() =>
                              download(
                                "notes.ics",
                                calendarFile(titleFor(active), active.remindAt!),
                              )
                            }
                          >
                            Add to calendar
                          </button>
                        </>
                      )}
                      <Link to="/studio/settings" className="text-sm underline">Task alerts in Settings</Link>
                    </div>
                  </div>
                </details>
                {active.url && active.kind !== "note" && (
                  <div className="space-y-2 border-t border-border pt-3">
                    <button
                      type="button"
                      className={quiet}
                      disabled={disabled || pageStatus?.pending}
                      onClick={() => void savePageText(active)}
                    >
                      {active.pageSnapshot ? "Refresh page text" : "Save page text"}
                    </button>
                    {pageStatus?.id === active.id && (
                      <p role="status" className="text-xs text-muted">
                        {pageStatus.text}
                      </p>
                    )}
                    {active.pageSnapshot && (
                      <details className="space-y-2 text-sm">
                        <summary className="cursor-pointer text-muted">Saved page copy</summary>
                        {active.pageSnapshot.title && (
                          <p className="font-medium">{active.pageSnapshot.title}</p>
                        )}
                        {active.pageSnapshot.description && (
                          <p>{active.pageSnapshot.description}</p>
                        )}
                        {active.pageSnapshot.articleText && (
                          <p className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words">
                            {active.pageSnapshot.articleText}
                          </p>
                        )}
                      </details>
                    )}
                  </div>
                )}
                <div className="border-t border-border pt-3">
                  <p className="mb-2 text-xs font-medium text-muted">Related memories</p>
                  {connections.length === 0 ? (
                    <p className="text-xs text-muted">
                      Connections will appear as your library grows.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {connections.map((p) => (
                        <div key={p.item?.id} className="flex items-center justify-between gap-2">
                          <button
                            className="min-w-0 truncate text-left text-sm underline-offset-2 hover:underline"
                            onClick={() => setSelected(p.item?.id || null)}
                          >
                            {p.item.title}
                            <span className="block truncate text-xs text-muted">{p.reason}</span>
                          </button>
                          {!p.edge && (
                            <button
                              className={quiet}
                              disabled={disabled}
                              onClick={() => addEdge(active.id, p.item.id, true)}
                            >
                              Dismiss
                            </button>
                          )}
                          {p.edge?.manual && (
                            <button
                              className="shrink-0 text-xs text-muted underline"
                              disabled={disabled}
                              onClick={() => removeEdge(p.edge!)}
                            >
                              Unlink
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {data.items.length > 1 && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (edgeTarget) addEdge(active.id, edgeTarget);
                      }}
                      className="mt-3 flex gap-2"
                    >
                      <select
                        aria-label="Connect another memory"
                        value={edgeTarget}
                        onChange={(e) => setEdgeTarget(e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-border bg-card p-2 text-xs"
                      >
                        <option value="">Connect another memory…</option>
                        {data.items
                          .filter((i) => i.id !== active.id)
                          .map((i) => (
                            <option key={i.id} value={i.id}>
                              {titleFor(i)}
                            </option>
                          ))}
                      </select>
                      <button className={quiet} disabled={disabled || !edgeTarget}>
                        Connect
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </section>
          )}
        </>
      )}
      {(view === "home" || view==="notes" || view==="tasks") && !active && (
        <div className="library-dock">
          {voiceDraft && !busy && (
            <div>
              <label className="block text-sm font-medium">Check transcript
                <textarea
                  aria-label="Unsaved voice transcript"
                  className="w-full rounded-xl border border-border p-2"
                  value={voiceDraft.body}
                  onChange={e=>setVoiceDraft({...voiceDraft,body:e.target.value})}
                />
              </label>
              {draftAudio&&<audio className="w-full" controls preload="none" src={draftAudio}/>}
              <div className="flex flex-wrap gap-3">
                <button className={quiet} disabled={disabled||!voiceDraft.body.trim()}
                  onClick={()=>void saveVoiceDraft({...voiceDraft,body:voiceDraft.body.trim()})}>Continue</button>
                <button className={quiet} onClick={()=>{setVoiceDraft(null);setDraftAudio(undefined);setStatus("Recording saved.")}}>Close</button>
              </div>
            </div>
          )}
          {attachment && (
            <div className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="truncate">{attachment.name}</span>
              <button
                aria-label="Remove attachment"
                disabled={busy}
                onClick={() => attach(undefined)}
              >
                ×
              </button>
            </div>
          )}
          {duplicate && !attachment && !recording && (
            <p className="mb-1 text-xs text-muted">
              {duplicate.exact ? "Already saved" : "Similar memory"} ·{" "}
              <button type="button" className="underline" onClick={() => focus(duplicate.item.id)}>
                {titleFor(duplicate.item)}
              </button>
            </p>
          )}
          {hint&&<button className="block w-full truncate py-1 text-left text-xs text-muted" onClick={()=>focus(hint.id)}>Related · {titleFor(hint)}</button>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addText(capture);
            }}
            className="library-compose"
          >
            <label title="Attach PDF, EPUB, TXT or Markdown" className="cursor-pointer text-2xl">
              +
              <input
                type="file"
                className="sr-only"
                aria-label="Attach a book"
                accept=".pdf,.epub,.txt,.md"
                disabled={disabled || recording}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) attach(f);
                  e.target.value = "";
                }}
              />
            </label>
            <textarea
              readOnly={busy}
              ref={input}
              aria-label="Capture a memory"
              id="nexus-capture"
              value={capture}
              onChange={(e) => changeCapture(e.target.value)}
              placeholder={recording ? "Recording…" : "Drop something…"}
              rows={1}
              className="min-w-0 flex-1 resize-none bg-transparent text-base leading-6 outline-none"
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  window.matchMedia("(pointer:fine)").matches
                ) {
                  e.preventDefault();
                  if (!disabled && !recording) e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button
              type="button"
              aria-label={recording ? "Stop recording" : transcribing ? "Transcribing…" : "Speak"}
              style={onPhone?{touchAction:"none",userSelect:"none"}:undefined}
              onContextMenu={e=>{if(onPhone)e.preventDefault()}}
              onPointerDown={e=>{
                if(!onPhone||e.pointerType!=="touch"||!e.isPrimary||gesture.current)return
                e.currentTarget.setPointerCapture(e.pointerId)
                if(recording||micPending.current){finishVoice();return}
                gesture.current={pointer:e.pointerId,x:e.clientX,at:performance.now(),cancel:false}
                void startRecording()
              }}
              onPointerMove={e=>{
                const g=gesture.current
                if(!g||g.pointer!==e.pointerId)return
                const cancel=e.clientX<g.x-58
                if(cancel!==g.cancel){g.cancel=cancel;setStatus(cancel?"Release to cancel":"Release to send · Slide left to cancel")}
              }}
              onPointerUp={e=>{
                const g=gesture.current
                if(!g||g.pointer!==e.pointerId)return
                gesture.current=null
                if(g.cancel||e.clientX<g.x-58)finishVoice(true)
                else if(performance.now()-g.at>=300)finishVoice()
                else if(recording)setStatus("Listening…")
              }}
              onLostPointerCapture={e=>{
                if(gesture.current?.pointer===e.pointerId){gesture.current=null;finishVoice(true)}
              }}
              onClick={e=>{
                if(onPhone&&((e.nativeEvent as PointerEvent).pointerType==="touch"||
                  (e.nativeEvent as MouseEvent & {sourceCapabilities?:{firesTouchEvents:boolean}}).sourceCapabilities?.firesTouchEvents))return
                if(recording)finishVoice()
                else void startRecording()
              }}
              disabled={(!recording && disabled) || transcribing || !!voiceDraft}
            >
              {recording ? <span className="text-red-300">■</span> : <Icon name="mic" />}
            </button>
            <button
              type="submit"
              disabled={(!capture.trim() && !attachment) || disabled || recording || transcribing}
              className="rounded-full bg-white px-3 text-sm font-medium text-[var(--navy)]"
            >
              {busy ? "…" : "Send"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
