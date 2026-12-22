export const DB_NAME = 'lancamentos-ti-local'
export const DB_VERSION = 4
export const MONTHS_STORE = 'meses'
export const SUPPLIERS_STORE = 'fornecedores'
export const PANELS_STORE = 'paineis'
export const FILES_STORE = 'arquivos'

let databasePromise: Promise<IDBDatabase> | null = null

export async function readAllRecords<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll()
    request.onsuccess = () => resolve(request.result as T[])
    request.onerror = () => reject(request.error)
  })
}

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
      if (!db.objectStoreNames.contains(FILES_STORE)) {
        db.createObjectStore(FILES_STORE, { keyPath: 'id' })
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
