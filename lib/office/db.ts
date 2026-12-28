import postgres from 'postgres'

/**
 * The office polls, so it keeps its own very small database client: one connection,
 * released two seconds after the last query. The shared pooler allows 15 sessions in all,
 * and the rest of the portal needs most of them.
 *
 * Do not point this at the pooler's transaction mode (port 6543): queries with typed
 * parameters hang there with this driver (tried Dec 27, 2026; every office request stalled).
 */
let sql: ReturnType<typeof postgres> | null = null
export function officeDb() {
  const raw = process.env.SCAN_DATABASE_URL
  if (!raw) throw new Error('SCAN_DATABASE_URL not set')
  if (!sql) sql = postgres(raw, { max: 1, idle_timeout: 2, connect_timeout: 10, max_lifetime: 60 * 5, prepare: false, ssl: 'require' })
  return sql
}
