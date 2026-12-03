import { definePersistenceAdapter } from "@docs-sdk-dev/core/context"

let database: Promise<IDBDatabase> | undefined

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("docs-sdk-playground-preferences", 1)
    request.onupgradeneeded = () => request.result.createObjectStore("preferences")
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch((error) => {
    database = undefined
    throw error
  })
  return database
}

async function run<T>(
  mode: IDBTransactionMode,
  signal: AbortSignal,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase()
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("preferences", mode)
    const abort = () => transaction.abort()
    signal.addEventListener("abort", abort, { once: true })
    const request = operation(transaction.objectStore("preferences"))
    transaction.oncomplete = () => {
      signal.removeEventListener("abort", abort)
      resolve(request.result)
    }
    transaction.onabort = () => {
      signal.removeEventListener("abort", abort)
      reject(signal.reason ?? transaction.error)
    }
  })
}

export default {
  adapters: [
    definePersistenceAdapter({
      id: "example/indexed-db",
      read: (key, { signal }) => run("readonly", signal, (store) => store.get(key)),
      async write(key, value, { signal }) {
        await run("readwrite", signal, (store) => store.put(value, key))
      },
      async remove(key, { signal }) {
        await run("readwrite", signal, (store) => store.delete(key))
      },
    }),
  ],
  migrations: {
    "example/reading-style": (value: unknown, version: number) =>
      version === 1 && value === "expanded" ? "detailed" : undefined,
  },
}
