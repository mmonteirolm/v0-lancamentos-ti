import { MONTHS_STORE, openDatabase, PANELS_STORE, SUPPLIERS_STORE } from './local-db'

export const BACKUP_APP = 'lancamentos-ti'
export const BACKUP_VERSION = 1
const MONTH_RECORD_VERSION = 2
const SUPPLIERS_REGISTRY_KEY = 'registry'

type BackupEntry = {
  id: string
  date: string
  nf: string
  orderNumber: string
  checkbox: boolean
  value: string
  branch: string
  cnpj: string
  supplier: string
  issueDate: string
  dueDate: string
  notes: string
}

type BackupMonth = { month: string; entries: BackupEntry[]; updatedAt: string; version: number }
type BackupSupplier = { id: string; cnpj: string; razaoSocial: string }
type BackupPanel = { id: string; data: unknown; updatedAt?: string }

export type BackupFile = {
  app: string
  version: number
  exportedAt: string
  months: BackupMonth[]
  suppliers: BackupSupplier[]
  panels: BackupPanel[]
}

export type RestoreResult = { months: number; suppliers: number; panels: number }

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function text(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function idOrNew(value: unknown) {
  return typeof value === 'string' && value ? value : crypto.randomUUID()
}

function sanitizeMonth(record: unknown): BackupMonth | null {
  if (!isRecord(record)) return null
  const month = typeof record.month === 'string' && /^\d{4}-\d{2}$/.test(record.month) ? record.month : null
  if (!month || !Array.isArray(record.entries)) return null
  const entries: BackupEntry[] = record.entries.filter(isRecord).map((entry) => ({
    id: idOrNew(entry.id),
    date: text(entry.date),
    nf: text(entry.nf),
    orderNumber: text(entry.orderNumber),
    checkbox: entry.checkbox === true,
    value: text(entry.value),
    branch: text(entry.branch),
    cnpj: text(entry.cnpj),
    supplier: text(entry.supplier),
    issueDate: text(entry.issueDate),
    dueDate: text(entry.dueDate),
    notes: text(entry.notes),
  }))
  return {
    month,
    entries,
    updatedAt: text(record.updatedAt) || new Date().toISOString(),
    version: MONTH_RECORD_VERSION,
  }
}

function sanitizeSuppliers(value: unknown): BackupSupplier[] {
  if (!Array.isArray(value)) return []
  return value.filter(isRecord).map((supplier) => ({
    id: idOrNew(supplier.id),
    cnpj: text(supplier.cnpj),
    razaoSocial: text(supplier.razaoSocial),
  }))
}

function sanitizePanel(record: unknown): BackupPanel | null {
  if (!isRecord(record) || typeof record.id !== 'string' || !record.id) return null
  return {
    id: record.id,
    data: record.data,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : undefined,
  }
}

function getAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll()
    request.onsuccess = () => resolve(request.result as T[])
    request.onerror = () => reject(request.error)
  })
}

export async function createBackup(): Promise<BackupFile> {
  const db = await openDatabase()
  const [monthRecords, supplierRecords, panelRecords] = await Promise.all([
    getAllFromStore<unknown>(db, MONTHS_STORE),
    getAllFromStore<unknown>(db, SUPPLIERS_STORE),
    getAllFromStore<unknown>(db, PANELS_STORE),
  ])

  const months = monthRecords.flatMap((record) => {
    const month = sanitizeMonth(record)
    return month ? [month] : []
  })
  const registry = supplierRecords.find((record) => isRecord(record) && record.id === SUPPLIERS_REGISTRY_KEY)
  const suppliers = sanitizeSuppliers(isRecord(registry) ? registry.suppliers : [])
  const panels = panelRecords.flatMap((record) => {
    const panel = sanitizePanel(record)
    return panel ? [panel] : []
  })

  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    months,
    suppliers,
    panels,
  }
}

export async function restoreBackup(raw: unknown): Promise<RestoreResult> {
  if (!isRecord(raw) || raw.app !== BACKUP_APP) {
    throw new Error('Arquivo de backup inválido.')
  }
  if (!Array.isArray(raw.months) || !Array.isArray(raw.suppliers) || !Array.isArray(raw.panels)) {
    throw new Error('Arquivo de backup incompleto.')
  }

  const months = raw.months.flatMap((record) => {
    const month = sanitizeMonth(record)
    return month ? [month] : []
  })
  const suppliers = sanitizeSuppliers(raw.suppliers)
  const panels = raw.panels.flatMap((record) => {
    const panel = sanitizePanel(record)
    return panel ? [panel] : []
  })

  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction([MONTHS_STORE, SUPPLIERS_STORE, PANELS_STORE], 'readwrite')
    const monthsStore = transaction.objectStore(MONTHS_STORE)
    const suppliersStore = transaction.objectStore(SUPPLIERS_STORE)
    const panelsStore = transaction.objectStore(PANELS_STORE)
    monthsStore.clear()
    suppliersStore.clear()
    panelsStore.clear()
    for (const month of months) monthsStore.put(month)
    suppliersStore.put({ id: SUPPLIERS_REGISTRY_KEY, suppliers, updatedAt: new Date().toISOString() })
    for (const panel of panels) {
      panelsStore.put({ id: panel.id, data: panel.data, updatedAt: panel.updatedAt ?? new Date().toISOString() })
    }
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })

  return { months: months.length, suppliers: suppliers.length, panels: panels.length }
}
