import { digits } from './cnpj'
import { notifyLocalChange } from './file-sync'
import { openDatabase, PANELS_STORE } from './local-db'

export type VivoRow = {
  id: string
  value: string
  order: string
}

export type VivoData = {
  noteValue: string
  rows: VivoRow[]
}

export const VIVO_ROW_COUNT = 5

export type ChecklistItem = {
  id: string
  supplier: string
}

export type InfoTableKey = 'produtos' | 'gerais' | 'servicos' | 'remessas'

export type InfoRow = {
  id: string
  code: string
  label: string
}

export type InfoData = Record<InfoTableKey, InfoRow[]>

export type EvaluatedChecklistItem = ChecklistItem & { done: boolean }

export type ChecklistEvaluation = {
  rows: EvaluatedChecklistItem[]
  total: number
  done: number
  missing: number
}

type PanelRecord = {
  id: string
  data?: unknown
  updatedAt?: string
}

const VIVO_KEY_PREFIX = 'vivo-movel'
const CHECKLIST_KEY = 'checklist'
const INFO_KEY = 'info-tables'
const LAST_MONTH_KEY = 'ui-last-month'
const INFO_TABLE_KEYS: InfoTableKey[] = ['produtos', 'gerais', 'servicos', 'remessas']
let writeQueue: Promise<void> = Promise.resolve()

const vivoRowId = (index: number) => `vivo-${String(index + 1).padStart(2, '0')}`

export function createVivoRows(): VivoRow[] {
  return Array.from({ length: VIVO_ROW_COUNT }, (_, index) => ({
    id: vivoRowId(index),
    value: '',
    order: '',
  }))
}

export function createVivoData(): VivoData {
  return { noteValue: '', rows: createVivoRows() }
}

export function vivoRowLabel(index: number) {
  return `VIVO ${String(index + 1).padStart(2, '0')}`
}

export function createChecklistItem(): ChecklistItem {
  return { id: crypto.randomUUID(), supplier: '' }
}

export function createInfoRow(): InfoRow {
  return { id: crypto.randomUUID(), code: '', label: '' }
}

export function createInfoData(): InfoData {
  return { produtos: [], gerais: [], servicos: [], remessas: [] }
}

function sanitizeInfoRows(value: unknown): InfoRow[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const record = item as Record<string, unknown>
    return [{
      id: typeof record.id === 'string' && record.id ? record.id : crypto.randomUUID(),
      code: typeof record.code === 'string' ? record.code : '',
      label: typeof record.label === 'string' ? record.label : '',
    }]
  })
}

function sanitizeInfoData(value: unknown): InfoData {
  const record = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
  return INFO_TABLE_KEYS.reduce<InfoData>((result, key) => {
    result[key] = sanitizeInfoRows(record[key])
    return result
  }, createInfoData())
}

function sanitizeVivoData(value: unknown): VivoData {
  const record = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
  const rawRows: unknown[] = Array.isArray(value) ? value : record && Array.isArray(record.rows) ? record.rows : []
  const noteValue = record && typeof record.noteValue === 'string' ? record.noteValue : ''

  const rows = createVivoRows().map((base, index) => {
    const saved = rawRows[index]
    if (!saved || typeof saved !== 'object') return base
    const savedRecord = saved as Record<string, unknown>
    return {
      ...base,
      value: typeof savedRecord.value === 'string' ? savedRecord.value : '',
      order: digits(typeof savedRecord.order === 'string' ? savedRecord.order : '').slice(0, 5),
    }
  })

  return { noteValue, rows }
}

function vivoPayload(data: VivoData) {
  return {
    noteValue: data.noteValue,
    rows: createVivoRows().map((base, index) => ({
      id: base.id,
      value: data.rows[index]?.value ?? '',
      order: digits(data.rows[index]?.order ?? '').slice(0, 5),
    })),
  }
}

function sanitizeChecklistItems(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const record = item as Record<string, unknown>
    return [{
      id: typeof record.id === 'string' && record.id ? record.id : crypto.randomUUID(),
      supplier: typeof record.supplier === 'string' ? record.supplier : '',
    }]
  })
}

async function readPanel(id: string): Promise<unknown> {
  await writeQueue.catch(() => undefined)
  const db = await openDatabase()

  return new Promise((resolve, reject) => {
    const request = db.transaction(PANELS_STORE, 'readonly').objectStore(PANELS_STORE).get(id)
    request.onsuccess = () => resolve((request.result as PanelRecord | undefined)?.data)
    request.onerror = () => reject(request.error)
  })
}

function writePanel(id: string, data: unknown): Promise<void> {
  writeQueue = writeQueue.catch(() => undefined).then(async () => {
    const db = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(PANELS_STORE, 'readwrite')
      transaction.objectStore(PANELS_STORE).put({ id, data, updatedAt: new Date().toISOString() })
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
    notifyLocalChange()
  })

  return writeQueue
}

function deletePanel(id: string): Promise<void> {
  writeQueue = writeQueue.catch(() => undefined).then(async () => {
    const db = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(PANELS_STORE, 'readwrite')
      transaction.objectStore(PANELS_STORE).delete(id)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
    notifyLocalChange()
  })

  return writeQueue
}

export async function loadLastMonth(): Promise<string | null> {
  const data = await readPanel(LAST_MONTH_KEY)
  return typeof data === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(data) ? data : null
}

export function saveLastMonth(month: string) {
  return writePanel(LAST_MONTH_KEY, month)
}

export async function loadVivoData(month: string): Promise<VivoData | null> {
  const data = await readPanel(`${VIVO_KEY_PREFIX}:${month}`)
  if (data !== undefined) return sanitizeVivoData(data)

  const legacy = await readPanel(VIVO_KEY_PREFIX)
  if (legacy === undefined) return null

  const migrated = sanitizeVivoData(legacy)
  await writePanel(`${VIVO_KEY_PREFIX}:${month}`, vivoPayload(migrated))
  await deletePanel(VIVO_KEY_PREFIX)
  return migrated
}

export function saveVivoData(month: string, data: VivoData) {
  return writePanel(`${VIVO_KEY_PREFIX}:${month}`, vivoPayload(data))
}

export async function loadChecklistItems(): Promise<ChecklistItem[]> {
  const data = await readPanel(CHECKLIST_KEY)
  return data === undefined ? [] : sanitizeChecklistItems(data)
}

export function saveChecklistItems(items: ChecklistItem[]) {
  return writePanel(CHECKLIST_KEY, items.map(({ id, supplier }) => ({ id, supplier })))
}

export async function loadInfoData(): Promise<InfoData> {
  const data = await readPanel(INFO_KEY)
  return data === undefined ? createInfoData() : sanitizeInfoData(data)
}

export function saveInfoData(data: InfoData) {
  const payload = INFO_TABLE_KEYS.reduce<InfoData>((result, key) => {
    result[key] = data[key].map(({ id, code, label }) => ({ id, code, label }))
    return result
  }, createInfoData())
  return writePanel(INFO_KEY, payload)
}

export function parseBrl(value: string) {
  const raw = value.replace(/[^\d,]/g, '').replace(',', '.')
  return raw ? Number(raw) : 0
}

export function formatBrlInput(value: string) {
  const numeric = parseBrl(value)
  return numeric ? new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(numeric) : ''
}

export function formatBrl(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

export function isVivoRowValid(row: VivoRow) {
  const order = digits(row.order)
  return parseBrl(row.value) > 0 && order.length >= 1 && order.length <= 5
}

export function normalizeSupplierName(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function matchesSupplier(checklistName: string, tableName: string) {
  const needle = normalizeSupplierName(checklistName)
  const haystack = normalizeSupplierName(tableName)
  if (!needle || !haystack) return false
  return haystack.includes(needle) || (haystack.length >= 3 && needle.includes(haystack))
}

export function evaluateChecklist(items: ChecklistItem[], tableSuppliers: string[]): ChecklistEvaluation {
  const rows = items.map((item) => {
    const supplier = item.supplier.trim()
    const done = Boolean(supplier) && tableSuppliers.some((name) => matchesSupplier(supplier, name))
    return { ...item, done }
  })
  const namedRows = rows.filter((row) => row.supplier.trim().length > 0)
  const done = namedRows.filter((row) => row.done).length

  return { rows, total: namedRows.length, done, missing: namedRows.length - done }
}
