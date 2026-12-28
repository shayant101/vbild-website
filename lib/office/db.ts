import postgres from 'postgres'
import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * One database connection per request, closed before the request ends.
 *
 * Why: the portal's pooler allows 15 sessions in total. On serverless hosting an idle
 * function is frozen, and a frozen function cannot close its connection, so a client kept
 * open between requests can hold a session for as long as the function lives. The office
 * polls, so it must leave nothing behind: open, use, close.
 *
 * Do not point this at the pooler's transaction mode (port 6543): office requests stalled
 * there (Dec 27, 2026).
 */
type Sql = ReturnType<typeof postgres>
const scope = new AsyncLocalStorage<{ sql: Sql | null }>()

export function officeDb(): Sql {
  const s = scope.getStore()
  if (!s) throw new Error('officeDb() used outside withOfficeDb()')
  if (!s.sql) {
    const raw = process.env.SCAN_DATABASE_URL
    if (!raw) throw new Error('SCAN_DATABASE_URL not set')
    s.sql = postgres(raw, { max: 1, idle_timeout: 5, connect_timeout: 8, prepare: false, ssl: 'require' })
  }
  return s.sql
}

/** Run `fn` with a request-scoped connection (opened on first use) and always close it. */
export async function withOfficeDb<T>(fn: () => Promise<T>): Promise<T> {
  const s: { sql: Sql | null } = { sql: null }
  try { return await scope.run(s, fn) } finally { if (s.sql) await s.sql.end({ timeout: 2 }).catch(() => undefined) }
}
