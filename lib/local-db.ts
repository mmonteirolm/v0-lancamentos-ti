export const DB_NAME = 'lancamentos-ti-local'
export const DB_VERSION = 3
export const MONTHS_STORE = 'meses'
export const SUPPLIERS_STORE = 'fornecedores'
export const PANELS_STORE = 'paineis'

let databasePromise: Promise<IDBDatabase> | null = null

export function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(MONTHS_STORE)) {
        db.createObjectStore(MONTHS_STORE, { keyPath: 'month' })
      }
      if (!db.objectStoreNames.contains(SUPPLIERS_STORE)) {
        db.createObjectStore(SUPPLIERS_STORE, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains(PANELS_STORE)) {
        db.createObjectStore(PANELS_STORE, { keyPath: 'id' })
      }
    }

    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        databasePromise = null
      }
      resolve(db)
    }

    request.onerror = () => {
      databasePromise = null
      reject(request.error)
    }
  })

  return databasePromise
}
