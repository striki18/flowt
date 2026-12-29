import {Icon as RowIcon} from './layout'
import { useState } from "react";
import { secondary, useStudio } from "./layout";

export function DeviceBackup() {
  const { workspace } = useStudio();
  const [audio, include] = useState(false);
  const [busy, lock] = useState(false);
  const [status, report] = useState("");
  async function run(file?: File) {
    lock(true);
    report("");
    try {
      const backup = await import("./device-backup");
      if (file) report(await backup.restoreDevice(file));
      else {
        await backup.downloadDevice(workspace.sessions, audio);
        report("Backup prepared. Check your downloads.");
      }
    } catch (e) {
      report(
        e instanceof Error && e.name === "Error"
          ? e.message
          : file
            ? "Restore failed. Check the file and available space. Retrying keeps existing entries."
            : "Export failed. Check available space and try again.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <details name="preferences">
      <summary className="font-medium"><RowIcon name="backup" size={19}/>Backup and restore</summary>
      <p className="my-3 text-sm text-muted">
        Private, unencrypted JSON · 100 MB maximum. Includes Notes, books and bookmarks, loaded
        practice history, Freestyle entries and reviews. Excludes API keys, settings, drafts, original
        files and server audio.
      </p>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          disabled={busy}
          checked={audio}
          onChange={(e) => include(e.target.checked)}
        />
        Include local Freestyle and Notes audio. Downloaded copies do not expire. Restore respects the
        original 14-day limit.
      </label>
      <div className="my-3 flex flex-wrap gap-2">
        <button disabled={busy} className={secondary} onClick={() => void run()}>
          Download device backup
        </button>
        <label className={secondary}>
          Restore device backup
          <input
            aria-label="Restore device backup"
            disabled={busy}
            className="sr-only"
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void run(file);
            }}
          />
        </label>
      </div>
      <p role="status" className="text-sm">
        {busy ? "Working…" : status}
      </p>
    </details>
  );
}
