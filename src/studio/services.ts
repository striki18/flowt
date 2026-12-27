export type Track = 'train' | 'flow'
export type Accent = 'us' | 'uk' | 'au'
export type Settings = { accent: Accent; reminder: boolean; time: string; dismissedOn: string; notifiedOn: string; record: boolean; readAloud: boolean }
export type Skill = { name: string; value: number }
export type Assessment = { source: 'simulated' | 'gemini'; overall: number; skills: Skill[]; feedback: string; exercise: string; repeated?: string[]; alternatives?: string[]; quote?: string }
export type SessionConfig = { track: Track; itemId: string; title: string; subtitle: string; other: string; prompts: string[] }
export type Result = { id: string; config: SessionConfig; finishedAt: number; duration: number; turns: number; score: Assessment; recording: boolean }
export type Workspace = { sessions: Result[]; used: Record<string, string>; settings: Settings }
export type Identity = { id: string; name: string }

// Async boundaries for a future remote repository, identity provider and object storage.
export interface WorkspaceRepository {
  load(): Promise<Workspace>
  save(workspace: Workspace): Promise<void>
}
export interface AuthService {
  current(): Promise<Identity | null>
  signIn(email: string, password: string): Promise<Identity>
  register(email: string, password: string): Promise<Identity>
  requestReset(email: string): Promise<void>
  signOut(): Promise<void>
}
export interface RecordingStore {
  put(id: string, audio: Blob): Promise<void>
  get(id: string): Promise<Blob | undefined>
  clear(): Promise<void>
}

const key = 'flowt.workspace.v1'
export const defaultSettings: Settings = { accent: 'uk', reminder: false, time: '18:00', dismissedOn: '', notifiedOn: '', record: true, readAloud: true }
export const emptyWorkspace = (): Workspace => ({ sessions: [], used: {}, settings: { ...defaultSettings } })

export const browserRepository: WorkspaceRepository = {
  async load() {
    const raw = localStorage.getItem(key)
    if (!raw) return emptyWorkspace()
    const value = JSON.parse(raw) as Partial<Workspace>
    return { sessions: value.sessions ?? [], used: value.used ?? {}, settings: { ...defaultSettings, ...value.settings } }
  },
  async save(workspace) { localStorage.setItem(key, JSON.stringify(workspace)) },
}

async function dbRequest<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('flowt-audio', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('recordings')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Recording storage is blocked by another tab.'))
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('recordings', mode)
      const request = run(transaction.objectStore('recordings'))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error ?? new Error('Recording storage was interrupted.'))
    })
  } finally { db.close() }
}

export const browserRecordings: RecordingStore = {
  async put(id, audio) { await dbRequest('readwrite', store => store.put(audio, id)) },
  get: id => dbRequest('readonly', store => store.get(id)),
  async clear() { await dbRequest('readwrite', store => store.clear()) },
}
