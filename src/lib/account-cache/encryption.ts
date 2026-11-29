import type { DBCore, DBCoreTransaction, Middleware } from 'dexie';

const utf8 = new TextEncoder();
type Row = Record<string, unknown> & { id: string };
interface SealedRow extends Row { iv: Uint8Array<ArrayBuffer>; sealed: ArrayBuffer }

// WebCrypto completes outside IndexedDB's task. Each concurrent DBCore
// request resumes inside an IDB success event on its own native transaction.
function whileActive<T>(transaction: DBCoreTransaction, work: Promise<T>): Promise<T> {
  const tx = transaction as IDBTransaction;
  return new Promise<T>((resolve, reject) => {
    const store = tx.objectStore(tx.objectStoreNames[0]);
    let finish: (() => void) | undefined;
    work.then(value => { finish = () => resolve(value); }, error => { finish = () => reject(error); });
    function poll() {
      const request = store.getKey('');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => { if (finish) finish(); else poll(); };
    }
    poll();
  });
}
export async function importCacheKey(encoded: string): Promise<CryptoKey> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(encoded)) throw new Error('Invalid cache key.');
  const bytes = Uint8Array.from(atob(encoded.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

// IndexedDB needs the declared index fields to execute existing Dexie queries.
// Bind their values to the ciphertext so edits or row swaps fail authentication.
export function privateRows(accountId: string, key: CryptoKey): Middleware<DBCore> {
  return {
    stack: 'dbcore', name: 'private-account-records', level: -10,
    create(down) {
      return { ...down,
      transaction(stores, mode, options) {
        return down.transaction(mode === 'readwrite' ? Array.from(new Set([...stores, 'cacheStatus'])) : stores, mode, options);
      },
      table(name) {
        const table = down.table(name);
        if (name === 'cacheStatus') return table;
        const fields = ['id', ...table.schema.indexes.flatMap(index =>
          typeof index.keyPath === 'string' ? [index.keyPath] : [])];
        const indexed = (row: Row) => Object.fromEntries(fields.map(field => [field, row[field]]));
        const context = (row: Row) => utf8.encode(JSON.stringify([accountId, name, indexed(row)]));
        async function seal(row: Row) {
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: context(row) },
            key, utf8.encode(JSON.stringify(row)));
          return { ...indexed(row), iv, sealed };
        }
        async function open(row: SealedRow | undefined): Promise<Row | undefined> {
          if (!row) return undefined;
          const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: row.iv, additionalData: context(row) }, key, row.sealed);
          return JSON.parse(new TextDecoder().decode(plain)) as Row;
        }
        return {
          ...table,
          async mutate(request) {
            if (name !== 'syncState') {
              const dirty = await down.table('cacheStatus').mutate({ type: 'put', trans: request.trans, values: [{ id: 'status', dirty: true }] });
              if (dirty.numFailures) throw new Error('Local storage could not record a pending change.');
            }
            if (request.type !== 'put' && request.type !== 'add') return table.mutate(request);
            const values = await whileActive(request.trans, Promise.all(request.values.map(seal)));
            return table.mutate({ ...request, values });
          },
          async get(request) {
            return whileActive(request.trans, open(await table.get(request)));
          },
          async getMany(request) {
            return whileActive(request.trans, Promise.all((await table.getMany(request)).map(open)));
          },
          async query(request) {
            const result = await table.query(request);
            if (request.values === false) return result;
            return { result: await whileActive(request.trans, Promise.all(result.result.map(open))) };
          },
          async openCursor(request) {
            if (!request.values) return table.openCursor(request);
            // Dexie's onNext is synchronous, including for anyOf and reverse().
            // Decrypt the matching range in the same transaction before opening it.
            const rows = await table.query({ trans: request.trans, query: request.query, values: true });
            const decoded = await whileActive(request.trans, Promise.all(rows.result.map(open)));
            const byKey = new Map(decoded.map(row => [row!.id, row]));
            const cursor = await table.openCursor(request);
            if (cursor) Object.defineProperty(cursor, 'value', { get: () => byKey.get(cursor.primaryKey) });
            return cursor;
          },
        };
      } };
    },
  };
}
