import { digits } from './cnpj'
import { notifyLocalChange } from './file-sync'
import { openDatabase, SUPPLIERS_STORE } from './local-db'

export type Supplier = {
  id: string
  cnpj: string
  razaoSocial: string
}

type StoredRegistry = {
  id: string
  suppliers?: unknown
  updatedAt?: string
}

const REGISTRY_KEY = 'registry'
let writeQueue: Promise<void> = Promise.resolve()

function sanitizeSuppliers(value: unknown): Supplier[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const record = item as Record<string, unknown>
    const id = typeof record.id === 'string' && record.id ? record.id : crypto.randomUUID()
    const cnpj = digits(typeof record.cnpj === 'string' ? record.cnpj : '').slice(0, 14)
    const razaoSocial = typeof record.razaoSocial === 'string' ? record.razaoSocial : ''
    return [{ id, cnpj, razaoSocial }]
  })
}

export async function loadSuppliers(): Promise<Supplier[]> {
  await writeQueue.catch(() => undefined)
  const db = await openDatabase()

  return new Promise((resolve, reject) => {
    const request = db.transaction(SUPPLIERS_STORE, 'readonly').objectStore(SUPPLIERS_STORE).get(REGISTRY_KEY)
    request.onsuccess = () => {
      const record = request.result as StoredRegistry | undefined
      resolve(sanitizeSuppliers(record?.suppliers))
    }
    request.onerror = () => reject(request.error)
  })
}

export function saveSuppliers(suppliers: Supplier[]): Promise<void> {
  const snapshot = suppliers.map(({ id, cnpj, razaoSocial }) => ({ id, cnpj: digits(cnpj).slice(0, 14), razaoSocial }))

  writeQueue = writeQueue.catch(() => undefined).then(async () => {
    const db = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(SUPPLIERS_STORE, 'readwrite')
      transaction.objectStore(SUPPLIERS_STORE).put({
        id: REGISTRY_KEY,
        suppliers: snapshot,
        updatedAt: new Date().toISOString(),
      })
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
    notifyLocalChange()
  })

  return writeQueue
}

export function findDuplicateCnpjs(suppliers: Supplier[]) {
  const counts = new Map<string, number>()

  for (const supplier of suppliers) {
    const cnpj = digits(supplier.cnpj)
    if (cnpj.length !== 14) continue
    counts.set(cnpj, (counts.get(cnpj) ?? 0) + 1)
  }

  return new Set(Array.from(counts).filter(([, count]) => count > 1).map(([cnpj]) => cnpj))
}

export function buildSupplierLookup(suppliers: Supplier[]) {
  const lookup = new Map<string, string>()
  const counts = new Map<string, number>()

  for (const supplier of suppliers) {
    const cnpj = digits(supplier.cnpj)
    const razaoSocial = supplier.razaoSocial.trim()
    if (cnpj.length !== 14 || !razaoSocial) continue

    counts.set(cnpj, (counts.get(cnpj) ?? 0) + 1)
    if (!lookup.has(cnpj)) lookup.set(cnpj, razaoSocial)
  }

  for (const [cnpj, count] of counts) {
    if (count > 1) lookup.delete(cnpj)
  }

  return lookup
}
