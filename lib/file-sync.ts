import { BACKUP_APP, createBackup, restoreBackup, type BackupFile, type RestoreResult } from './backup'
import { FILES_STORE, openDatabase } from './local-db'

const HANDLE_RECORD_ID = 'arquivo-vinculado'
const SUGGESTED_FILE_NAME = 'lancamentos-ti-dados.json'
const SYNC_DELAY_MS = 500

type PermissionState = 'granted' | 'denied' | 'prompt'

type WritableFileStream = {
  write(data: Blob | string): Promise<void>
  close(): Promise<void>
  abort?(reason?: unknown): Promise<void>
}

export type LinkedFileHandle = {
  kind: 'file'
  name: string
  getFile(): Promise<File>
  createWritable(): Promise<WritableFileStream>
  queryPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>
  requestPermission?(descriptor?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>
}

type SaveFilePicker = (options?: {
  suggestedName?: string
  types?: { description?: string; accept: Record<string, string[]> }[]
}) => Promise<LinkedFileHandle>

export type FileSyncStatus = 'unlinked' | 'ready' | 'syncing' | 'synced' | 'needs-permission' | 'error'

export type FileSyncState = {
  supported: boolean
  linkedName: string | null
  status: FileSyncStatus
  lastSyncedAt: number | null
  message: string | null
}

export type LinkFileResult =
  | { ok: true; name: string; restored: RestoreResult | null; message: string }
  | { ok: false; message: string }

export type RestoreLinkedResult =
  | { ok: true; result: RestoreResult }
  | { ok: false; message: string }

const listeners = new Set<() => void>()
let state: FileSyncState = {
  supported: false,
  linkedName: null,
  status: 'unlinked',
  lastSyncedAt: null,
  message: null,
}
let linkedHandle: LinkedFileHandle | null = null
let initPromise: Promise<void> | null = null
let authorizePromise: Promise<boolean> | null = null
let syncTimer: number | null = null
let writeChain: Promise<void> = Promise.resolve()
let gestureListenerInstalled = false

function setState(patch: Partial<FileSyncState>) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

export function getFileSyncState(): FileSyncState {
  return state
}

export function subscribeFileSync(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getPicker(): SaveFilePicker | null {
  if (typeof window === 'undefined') return null
  const picker = (window as Window & { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker
  return typeof picker === 'function' ? picker.bind(window) : null
}

async function readStoredHandle(): Promise<LinkedFileHandle | null> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = db.transaction(FILES_STORE, 'readonly').objectStore(FILES_STORE).get(HANDLE_RECORD_ID)
    request.onsuccess = () => {
      const record = request.result as { handle?: LinkedFileHandle } | undefined
      resolve(record?.handle ?? null)
    }
    request.onerror = () => reject(request.error)
  })
}

async function storeHandle(handle: LinkedFileHandle | null) {
  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(FILES_STORE, 'readwrite')
    const store = transaction.objectStore(FILES_STORE)
    if (handle) store.put({ id: HANDLE_RECORD_ID, handle, updatedAt: new Date().toISOString() })
    else store.delete(HANDLE_RECORD_ID)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

async function queryPermission(handle: LinkedFileHandle, mode: 'read' | 'readwrite'): Promise<PermissionState> {
  if (typeof handle.queryPermission !== 'function') return 'granted'
  try {
    return await handle.queryPermission({ mode })
  } catch {
    return 'prompt'
  }
}

function queueWrite(task: () => Promise<void>) {
  writeChain = writeChain.catch(() => undefined).then(task)
  return writeChain
}

function serializeBackup(backup: BackupFile) {
  return `${JSON.stringify(backup, null, 2)}\n`
}

async function writeBackupToHandle(handle: LinkedFileHandle) {
  const backup = await createBackup()
  const writable = await handle.createWritable()
  try {
    await writable.write(serializeBackup(backup))
    await writable.close()
  } catch (error) {
    await writable.abort?.().catch(() => undefined)
    throw error
  }
}

async function flushFileSync(): Promise<void> {
  const handle = linkedHandle
  if (!handle) return
  const permission = await queryPermission(handle, 'readwrite')
  if (permission !== 'granted') {
    setState({ status: 'needs-permission', message: null })
    return
  }
  setState({ status: 'syncing', message: null })
  try {
    await queueWrite(() => writeBackupToHandle(handle))
    setState({ status: 'synced', lastSyncedAt: Date.now(), message: null })
  } catch {
    setState({
      status: 'error',
      message: 'Não foi possível gravar no arquivo vinculado. Verifique se o arquivo continua na pasta e se não está aberto em outro programa.',
    })
  }
}

function promptOnNextGesture() {
  if (gestureListenerInstalled || typeof document === 'undefined') return
  gestureListenerInstalled = true
  const handler = () => {
    document.removeEventListener('pointerdown', handler, true)
    document.removeEventListener('keydown', handler, true)
    void authorizeFileSync()
  }
  document.addEventListener('pointerdown', handler, true)
  document.addEventListener('keydown', handler, true)
}

export function initFileSync(): Promise<void> {
  if (initPromise) return initPromise
  initPromise = (async () => {
    const supported = Boolean(getPicker())
    if (!supported) {
      setState({ supported: false })
      return
    }
    try {
      const stored = await readStoredHandle()
      if (!stored) {
        setState({ supported: true })
        return
      }
      linkedHandle = stored
      const permission = await queryPermission(stored, 'readwrite')
      setState({
        supported: true,
        linkedName: stored.name,
        status: permission === 'granted' ? 'ready' : 'needs-permission',
        message: null,
      })
      if (permission === 'prompt') promptOnNextGesture()
    } catch {
      setState({ supported: true })
    }
  })()
  return initPromise
}

export function authorizeFileSync(): Promise<boolean> {
  const handle = linkedHandle
  if (!handle) return Promise.resolve(false)
  if (authorizePromise) return authorizePromise

  authorizePromise = (async () => {
    try {
      let permission = await queryPermission(handle, 'readwrite')
      if (permission === 'prompt' && typeof handle.requestPermission === 'function') {
        permission = await handle.requestPermission({ mode: 'readwrite' })
      }
      if (permission === 'granted') {
        setState({ status: state.lastSyncedAt ? 'synced' : 'ready', message: null })
        return true
      }
      setState({
        status: 'needs-permission',
        message: permission === 'denied'
          ? 'O acesso ao arquivo foi negado pelo navegador. Desvincule e vincule o arquivo novamente para permitir a gravação.'
          : null,
      })
      return false
    } catch {
      setState({ status: 'needs-permission', message: null })
      return false
    } finally {
      authorizePromise = null
    }
  })()

  return authorizePromise
}

export function notifyLocalChange() {
  if (!linkedHandle || state.status === 'needs-permission' || state.status === 'unlinked') return
  if (syncTimer !== null) window.clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => {
    syncTimer = null
    void flushFileSync()
  }, SYNC_DELAY_MS)
}

export async function syncNow(): Promise<void> {
  if (syncTimer !== null) {
    window.clearTimeout(syncTimer)
    syncTimer = null
  }
  if (!linkedHandle) return
  await flushFileSync()
}

function isBackupFile(value: unknown): value is BackupFile {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return record.app === BACKUP_APP && Array.isArray(record.months) && Array.isArray(record.suppliers) && Array.isArray(record.panels)
}

function hasBackupData(backup: BackupFile) {
  return backup.months.length > 0 || backup.suppliers.length > 0 || backup.panels.length > 0
}

function parseBackupText(text: string): BackupFile | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const parsed: unknown = JSON.parse(trimmed)
  if (!isBackupFile(parsed)) throw new Error('Arquivo não é um backup do Lançamentos TI.')
  return parsed
}

export async function linkBackupFile(): Promise<LinkFileResult> {
  const picker = getPicker()
  if (!picker) {
    return { ok: false, message: 'Este navegador não oferece o seletor de arquivos do File System Access API. Use o Chrome ou o Edge para vincular um arquivo.' }
  }

  let handle: LinkedFileHandle
  try {
    handle = await picker({
      suggestedName: SUGGESTED_FILE_NAME,
      types: [{ description: 'Dados do Lançamentos TI (JSON)', accept: { 'application/json': ['.json'] } }],
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return { ok: false, message: '' }
    return { ok: false, message: 'Não foi possível abrir o seletor de arquivos.' }
  }

  let existing: BackupFile | null = null
  try {
    const text = await (await handle.getFile()).text()
    existing = parseBackupText(text)
  } catch {
    return {
      ok: false,
      message: 'O arquivo escolhido não é um backup do Lançamentos TI. Escolha um arquivo .json novo ou um backup gerado por este app.',
    }
  }

  try {
    linkedHandle = handle
    await storeHandle(handle)

    if (existing && hasBackupData(existing)) {
      const restored = await restoreBackup(existing)
      setState({ supported: true, linkedName: handle.name, status: 'ready', message: null })
      return {
        ok: true,
        name: handle.name,
        restored,
        message: `Arquivo "${handle.name}" vinculado. Os dados que já estavam nele foram carregados neste navegador.`,
      }
    }

    await queueWrite(() => writeBackupToHandle(handle))
    setState({
      supported: true,
      linkedName: handle.name,
      status: 'synced',
      lastSyncedAt: Date.now(),
      message: null,
    })
    return {
      ok: true,
      name: handle.name,
      restored: null,
      message: `Arquivo "${handle.name}" vinculado. As alterações agora são gravadas nele automaticamente.`,
    }
  } catch {
    linkedHandle = null
    await storeHandle(null).catch(() => undefined)
    setState({ supported: true, linkedName: null, status: 'unlinked', lastSyncedAt: null, message: null })
    return { ok: false, message: 'Não foi possível gravar no arquivo escolhido.' }
  }
}

export async function restoreFromLinkedFile(): Promise<RestoreLinkedResult> {
  const handle = linkedHandle
  if (!handle) return { ok: false, message: 'Nenhum arquivo está vinculado.' }
  try {
    let permission = await queryPermission(handle, 'read')
    if (permission === 'prompt' && typeof handle.requestPermission === 'function') {
      permission = await handle.requestPermission({ mode: 'read' })
    }
    if (permission !== 'granted') {
      return { ok: false, message: 'O navegador não concedeu permissão para ler o arquivo vinculado.' }
    }
    const text = await (await handle.getFile()).text()
    const backup = parseBackupText(text)
    if (!backup) return { ok: false, message: 'O arquivo vinculado está vazio.' }
    const result = await restoreBackup(backup)
    return { ok: true, result }
  } catch {
    return { ok: false, message: 'Não foi possível ler o arquivo vinculado. Verifique se ele contém um backup válido.' }
  }
}

export async function unlinkBackupFile(): Promise<void> {
  if (syncTimer !== null) {
    window.clearTimeout(syncTimer)
    syncTimer = null
  }
  linkedHandle = null
  await storeHandle(null).catch(() => undefined)
  setState({ supported: true, linkedName: null, status: 'unlinked', lastSyncedAt: null, message: null })
}
