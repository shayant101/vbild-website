import postgres from 'postgres'

/**
 * The office polls every few seconds, so it must not hold database sessions.
 * The shared pooler allows only 15 clients in session mode (port 5432); the same pooler in
 * transaction mode (port 6543) lends a connection per transaction and takes it straight back.
 * The office only uses plain queries and transaction-scoped locks, which that mode supports.
 */
let sql: ReturnType<typeof postgres> | null = null
export function officeUrl(raw: string): string {
  try {
    const u = new URL(raw)
    if (/\.pooler\.supabase\.com$/i.test(u.hostname) && (u.port === '5432' || u.port === '')) u.port = '6543'
    return u.toString()
  } catch { return raw }
}
export function officeDb() {
  const raw = process.env.SCAN_DATABASE_URL
  if (!raw) throw new Error('SCAN_DATABASE_URL not set')
  if (!sql) sql = postgres(officeUrl(raw), { max: 1, idle_timeout: 5, connect_timeout: 10, prepare: false, ssl: 'require' })
  return sql
}
