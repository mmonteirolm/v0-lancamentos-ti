import { digits } from './cnpj'
import { openDatabase, PANELS_STORE } from './local-db'

export type VivoRow = {
  id: string
  value: string
  order: string
}

export type ChecklistItem = {
  id: string
  supplier: string
}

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

const VIVO_KEY = 'vivo-movel'
const CHECKLIST_KEY = 'checklist'
let writeQueue: Promise<void> = Promise.resolve()

export function createVivoRow(): VivoRow {
  return { id: crypto.randomUUID(), value: '', order: '' }
}

export function createChecklistItem(): ChecklistItem {
  return { id: crypto.randomUUID(), supplier: '' }
}

function sanitizeVivoRows(value: unknown): VivoRow[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const record = item as Record<string, unknown>
    return [{
      id: typeof record.id === 'string' && record.id ? record.id : crypto.randomUUID(),
      value: typeof record.value === 'string' ? record.value : '',
      order: digits(typeof record.order === 'string' ? record.order : '').slice(0, 5),
    }]
  })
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
  })

  return writeQueue
}

export async function loadVivoRows(): Promise<VivoRow[] | null> {
  const data = await readPanel(VIVO_KEY)
  return data === undefined ? null : sanitizeVivoRows(data)
}

export function saveVivoRows(rows: VivoRow[]) {
  return writePanel(VIVO_KEY, rows.map(({ id, value, order }) => ({ id, value, order })))
}

export async function loadChecklistItems(): Promise<ChecklistItem[]> {
  const data = await readPanel(CHECKLIST_KEY)
  return data === undefined ? [] : sanitizeChecklistItems(data)
}

export function saveChecklistItems(items: ChecklistItem[]) {
  return writePanel(CHECKLIST_KEY, items.map(({ id, supplier }) => ({ id, supplier })))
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
